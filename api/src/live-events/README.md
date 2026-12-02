# live-events

Tells open boards what happened to their project, inside this process. It owns the rooms
of listeners and the translation from domain events to the events a board hears. It does
not own the stream itself: the Server-Sent Events route is
[`board/live-events.controller.ts`](../board/live-events.controller.ts), which also checks
access when a stream opens. It has no routes and no tables.

## Events

`LiveEventsHandler` ([`live-events.handler.ts`](live-events.handler.ts)) handles these
domain events, and publishes one live event (`ProjectEvent`,
[`project-event.ts`](project-event.ts)) to the project's room:

| Domain event | Published by | Live event |
|---|---|---|
| `BoardChangedEvent` | board `ApplyOps`; exchange `ApplyImport`, into an existing project | `version`, with the new version |
| `ProjectRenamedEvent` | projects `RenameProject` | `meta` |
| `ProjectDeletedEvent` | projects `DeleteProject` | `deleted` |
| `ProjectAccessChangedEvent` | sharing `AcceptInvite`, `JoinViaLink`, `SetMemberRole`, `RemoveMember`, `SetLink` | `access` |
| `CitedSourcesChangedEvent` | sources `UpdateSource`, `DeleteSource`, `SetSourceFile`, `RemoveSourceFile` | `sources`, to every project that cites the source |

The stream adds two of its own: `version` first, when it opens, and `ping` every 25
seconds, so proxies do not close a quiet stream.

## Rules

- A live event carries no board content: a type, plus the version number for `version`.
  A client that hears one fetches what changed through the usual routes, which check
  access. ([`project-event.ts`](project-event.ts))
- Access is checked once, when the stream opens (`GetBoardVersionQuery`). The server does
  not close a stream when someone loses access. `access` tells the client to reload, and
  that reload is refused.
- One process only: `LiveEventsService` keeps the rooms in memory. Several API processes
  would need a shared bus instead (lot 7, in [STATUS.md](../../../STATUS.md)).
- A listener that throws is skipped, so one closed stream does not stop the others.
  ([`live-events.service.ts`](live-events.service.ts))
- The module is global, but only the SSE route injects `LiveEventsService`. Every other
  module publishes domain events on the `EventBus`.

## Lot notes

- `sources` came with lot 2. The API sends it, but the web app does not listen to it yet:
  the library interface is still to be built.
