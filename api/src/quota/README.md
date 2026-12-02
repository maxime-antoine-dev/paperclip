# quota

The storage quota of each account (lot 7, `QUOTA_MB`, 1000 by default, `0` for none), and
the hourly write budget (lot 12, `WRITE_MB_PER_HOUR`, 20 by default, `0` for none). It has
no route and no table: it counts what other modules store, and the modules that store or
write something ask it first. `GET /api/me/storage` ([accounts](../accounts/README.md)) and
the admin page ([moderation](../moderation/README.md)) show its counts.

## Services

From a global module:

- `QuotaService` ([`quota.service.ts`](quota.service.ts)):
  - `usage(userId, m?)` and `usageOf(userIds, m?)`: bytes of images, the source library,
    boards (with their history, comments and AI chats) and published pieces, the total, and
    the part of it in deleted projects (`deleted`, `deletedProjects`). Given a
    transaction's manager, they read inside it.
  - `read(ownerId)` then `check(m, read, adding, 'yours' | 'project')`: throws 413
    `QUOTA_EXCEEDED` when `adding` more bytes would take the account over its quota.
    `read` adds up the text parts (boards, history, comments, chats, entries) just before
    the transaction that stores; `check`, inside it, adds up what a store adds to (images,
    documents' files, published pieces), a few rows each. `project` words the error for an
    editor adding to someone else's project.
  - `assertRoom(ownerId, 'yours' | 'project')` (lot 12): throws 413 `QUOTA_EXCEEDED` when
    the account already stores more than 110% of its quota (`WRITE_REFUSED_AT`), for
    changes to what exists. Reads a usage at most a minute old.
  - `forget(ownerId)`: drops that cached usage, after something freed space or changed
    hands.
- `WriteBudget` ([`write-budget.service.ts`](write-budget.service.ts), lot 12):
  `within(userId, bytes, write)` counts bytes against the account's last hour and runs
  `write`, or throws 429 `WRITE_LIMIT` with `retryAfter`, the seconds until enough of the
  hour has gone by (sent as `Retry-After`). A write that is refused or fails is not
  counted, so a batch sent again after a busy database counts once. One write larger than
  the whole budget passes through an empty hour. Bytes are kept a minute to a bucket,
  which leaves the hour an hour after its last write: never short, at most a minute long.

## What is counted

| Part | Counted from | Whose |
|---|---|---|
| images | `upload.size` | the owner of the project |
| documents | `source.file_size`, and the text of each source entry (lot 12) | the owner of the library |
| boards | `project.state`, every `op_log.op`, and since lot 12 every `comment.body`, `ai_message.text` and `ai_proposal` (summary, changes, lines) | the owner of the project |
| published | `publication.snapshot` and `publication.files_size` | the owner of the project |

Deleted projects count until they are removed for good (lot 12): by `npm run purge` after
`PURGE_AFTER_DAYS`, or by their owner from Settings (`POST /api/me/storage/purge`, see
[projects](../projects/README.md)). Before lot 12 they stopped counting when deleted, so
someone could fill their quota, delete, and fill it again until the purge caught up.

## Who checks

| Where | Asks | For |
|---|---|---|
| uploads' `UploadImageCommand` | `check` | the image, to the project owner |
| sources' `AddSourceCommand`, `SetSourceFileCommand` | `check` | the document (a replaced one counts the difference) |
| projects' `CreateProjectCommand`, exchange's `ImportBoardCommand` and `ApplyImportCommand` | `check` | the new board |
| publishing's `PublishCommand` | `check` | the new snapshot and files, minus the ones they replace |
| board's `ApplyOpsCommand` (the board, AI apps over MCP, accepted AI proposals) | `assertRoom`, `spend` | the changes, as JSON |
| comments' `AddCommentCommand`, `EditCommentCommand` | `assertRoom`, `spend` | the comment |
| ai's `SendChatMessageCommand` | `assertRoom`, `spend` | the question |
| sources' `AddSourceCommand`, `UpdateSourceCommand`, `CopyFriendSourceCommand`, exchange's `ApplyImportCommand` | `assertRoom`, `spend` | the source's fields, or the whole import |

## Rules

- **Checked inside the transaction that stores.** Transactions run one at a time, so two
  uploads sent at once cannot both pass (before lot 12 the check read outside it, and they
  could). Only the parts a store adds to are read inside, so the transaction holds the
  database's turn for a few small sums, not the whole history; the text parts come from
  just before. Files written before that transaction are removed when it refuses; a
  publish is also checked before it writes its files.
- **Changes to what exists are refused only well over the quota.** Blocking someone at
  100% mid-sentence is worse than a board going a little over; the 10% margin lets them
  keep writing while they free space, and is there for what the minute-old usage misses.
  Removing a source or a document, removing deleted projects for good and a transfer
  drop the cached usage, so the next write sees the space at once. `npm run purge` runs in
  its own process: the API sees what it freed within the minute.
- **The write budget bounds how fast**, the quota how much. A script writing at full
  speed meets the budget within the hour; the quota, which now counts the text it writes,
  stops it for good. The budget counts what arrives, retries included; 20 MB an hour is
  far above what a person types.
- **It follows ownership.** A project handed on (sharing's transfer, lot 5) counts for its
  new owner from then on, with its images, history, comments and published piece. A
  transfer is never refused for the quota; the new owner's changes are, once well over.
- The full count is ten `sum()` queries and one `count()`, on the owner columns: no
  running total to keep in step.
- **In memory**: the cached usages and the budget start again when the API restarts, like
  the rate limits.
