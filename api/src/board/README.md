# board

The board's change log: applying changes, handing back the ones a client missed, and the
live stream of an open board. It owns `op_log` and `BoardService.applyOps`, the only code
that writes a board after its project is created. It does not own the board's shape or
what each change does: those are `normalizeOp` and `applyOp` in
[`core/src/ops.ts`](../../../core/src/ops.ts). Sync end to end is described in
[docs/architecture.md](../../../docs/architecture.md#sync).

## Routes

| Method | Path | Who | Dispatches |
|---|---|---|---|
| `POST` | `/api/projects/:id/ops` | editor | `ApplyOpsCommand` |
| `GET` | `/api/projects/:id/ops?since=<version>` | viewer | `GetOpsQuery` |
| `GET` | `/api/projects/:id/events` | viewer | `GetBoardVersionQuery`, then a Server-Sent Events stream |
| `PUT` | `/api/projects/:id/presence` | viewer, signed in | `SetPresenceCommand` |

The events route ([`live-events.controller.ts`](live-events.controller.ts)) is the one
controller allowed to use a service: it subscribes to `LiveEventsService`
([live-events](../live-events/README.md)). `api/eslint.config.mjs` lists it, with the reason.

## Commands

- `ApplyOpsCommand`: applies a client's changes in order, in one transaction, then answers
  each change's result and the log entries after the client's `since`, or `reset`.
  Publishes `BoardChangedEvent` when the version moved. An undo or a redo (lot 6) arrives
  as ordinary changes, computed in the browser by core's `inverseOf`; nothing here tells
  them apart.
- `SetPresenceCommand` (lot 5): which capsule and view a signed-in person has open, for one
  of their open streams (`connection`, from the stream's `hello`). Kept in memory by
  [live-events](../live-events/README.md); a closed stream answers `NOT_FOUND`, and the app
  waits for the reconnection's `hello`.

## Queries

- `GetOpsQuery`: the log entries after `since`, or `reset`.
- `GetBoardVersionQuery`: checks that the viewer may watch the project, and returns its
  version, the stream's first event.

## Events

- `BoardChangedEvent`, published by `ApplyOpsHandler`, and by exchange's
  `ApplyImportHandler` when an import lands in an existing project.
  [live-events](../live-events/README.md) turns it into `version`.

## Tables

| Entity | Table | Notes |
|---|---|---|
| `OpLogEntryEntity` | `op_log` | Primary key `(project_id, version)`; `(project_id, op_id)` unique (`op_log_op_id`). Holds the normalized op and the actor as JSON. Cascades from `project`; `user_id` becomes null when the account goes. |

## Rules

All in [`board.service.ts`](board.service.ts) unless named.

- **Dedup by op id.** A change whose id is already in the project's log is acknowledged
  with its version and not applied again, so a retry after a lost answer does no harm. The
  unique index backs it.
- **Normalized first.** `normalizeOp` checks each change's shape and fills in missing ids.
  The log keeps the normalized change.
- **A change that changes nothing** is acknowledged with no version and no log entry.
- **A refused change** (`OpError`) answers `ok: false` with the reason, and the rest of
  the batch goes on. Any other error rolls the whole batch back.
- **Citations.** A capsule added or edited to point to a library source may point only to
  a source of the person's own library, or to one the project already cites. A source
  that no longer exists is refused too.
- **Size.** If the board after the batch is over `LIMITS.boardBytes` (5 MB), the batch is
  rolled back with 413 `BOARD_FULL`. A request carries 1 to 100 changes, each with an id
  of 1 to 80 characters ([`dto/ops.dto.ts`](dto/ops.dto.ts)).
- **Abuse limits** (lot 12). Before the transaction, `ApplyOpsCommand` refuses with 413
  `QUOTA_EXCEEDED` when the project's owner stores more than 110% of their quota, then
  counts the batch against the writer's hour: 429 `WRITE_LIMIT` with `Retry-After` past
  `WRITE_MB_PER_HOUR` ([quota](../quota/README.md)). Nothing of a refused batch is
  written; the web app keeps it and sends it again later.
- **One write per batch.** When the version moved, `state`, `version`, `summary` and
  `updated_at` are written once, and `project_source` is brought in step with the board.
- **Reset.** A `since` that is missing, not a whole number, ahead of the board, or more
  than 500 versions behind (`MAX_ENTRIES`) answers `reset: true`, and the client reloads
  the whole board.
- **Editors are signed in.** An anonymous link visitor is only ever a viewer, so every
  logged change has an account behind it.
  ([`commands/apply-ops/apply-ops.handler.ts`](commands/apply-ops/apply-ops.handler.ts))
- **The stream** sends `version` first, then the project's live events, and `ping` every
  25 seconds.

## Lot notes

- Lot 5 added presence: the stream sends `hello` with its connection id before `version`,
  and joins the project's presence while it is open (signed-in viewers only).
- Since lot 2, a change may set a capsule's `sourceId` and `locator`. Capsules saved
  before lot 2 have neither, and older log entries never mention them.
