# health

Says whether the API process is up, for the Docker health check and load balancers. It
owns one route and nothing else. It touches no database, so it answers while the database
is busy.

## Routes

| Method | Path | Who | Dispatches |
|---|---|---|---|
| `GET` | `/api/health` | anyone | nothing: answers `{ "ok": true }` |

There is nothing to read or write, so the controller has no bus
([`health.controller.ts`](health.controller.ts)).
