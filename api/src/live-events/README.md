# live-events

Tells open boards what happened to their project, inside this process. It owns the rooms
of listeners, who is on each board (presence, lot 5), and the translation from domain
events to the events a board hears. It does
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
| `CommentsChangedEvent` | comments `AddComment`, `EditComment`, `ResolveComment`, `DeleteComment` | `comments` |

The stream adds its own: `hello` first, with the stream's connection id (lot 5), then
`version`, and `ping` every 25 seconds, so proxies do not close a quiet stream.

## Presence (lot 5)

`LiveEventsService` keeps, per project, who each open stream belongs to and which capsule
and view it last named (`join`, `focus`, `leave`). A signed-in stream joins when it opens
and leaves when it closes; board `SetPresence` (`PUT /api/projects/:id/presence`) calls
`focus`. Every change sends `presence` to the room: the people there, one entry per person
(the most recent of their tabs), which each client filters to leave itself out. Anonymous
link visitors receive it but are never in it. Nothing is stored: a restart forgets
everyone, and the streams reconnecting rebuild it.

Lot 30: an AI app that read or changed the project is in it too, after the people, as
`{ id: "app:<client id>", name, app: true }`, for `APP_PRESENCE_MS` (two minutes) after its
last call that worked. mcp's `AppAtWorkEvent` brings it (`appAt`); a timer takes it out and
sends `presence` again.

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
- The module is global, but only the SSE route and board `SetPresence` inject
  `LiveEventsService`. Every other module publishes domain events on the `EventBus`.

## Lot notes

- `sources` came with lot 2. The web app refetches the board's cited sources when it
  hears it.
- `hello`, `presence` and `comments` came with lot 5.
