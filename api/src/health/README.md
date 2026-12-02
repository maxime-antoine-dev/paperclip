# health

Says whether the API is up and whether it can work, for the Docker health check, load
balancers and uptime checks.

## Routes

| Method | Path | Who | Dispatches |
|---|---|---|---|
| `GET` | `/api/health` | anyone | nothing: answers `{ "ok": true }` |
| `GET` | `/api/health/ready` | anyone | `CheckReadyQuery` (lot 7) |

## Queries

- `CheckReadyQuery`: `{ ok: true, diskFree }` when the database answers `select 1` and the
  disk that holds `DATA_DIR` has room: at least 256 MB and 2% free. Otherwise 503
  `NOT_READY`, saying which. `diskFree` is null where the platform cannot tell.
  ([`queries/check-ready/check-ready.handler.ts`](queries/check-ready/check-ready.handler.ts))

## Rules

- `/api/health` touches no database, so it answers while the database is busy: it is the
  container's liveness check, and a busy database must not get the container restarted.
- `/api/health/ready` is what an uptime check watches (docs/deploy.md): a full disk is the
  failure a small server meets first.
