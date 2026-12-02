# Architecture

paperclip is one Node process serving one SQLite file. This page explains how the
pieces fit together and why. The code is the authority: if this page and the code
disagree, the code wins, and this page should be fixed in the same change.

## Layout

| Folder | Runs on | Holds |
|---|---|---|
| `src/shared` | server and browser | The board model (`model.ts`), operations (`ops.ts`), importer (`importer.ts`). No I/O. |
| `src/server` | Node | Config, database, migrations, auth, store, HTTP API, live events, mail. |
| `src/web` | browser | React pages, the board, the sync client, styles. |

The server runs TypeScript directly through Node's type stripping, so it has no build
step. That is why the code uses only erasable syntax (no enums, no parameter properties)
and imports files with their `.ts` extension. Only the web app is built, by Vite.

## Data model

A project is one **board**, stored as a JSON document in `project.state`:

- **topics**: ordered sections of the piece. The `inbox` topic always exists and comes first.
- **capsules**: one piece of material each. A capsule has a kind (event, quote, picture,
  study, external, analysis, figure, text, idea), a status (new, todo, progress, ready,
  written), text fields, an optional image, a "to check" flag, an optional request for
  AI help, and a short history.
- **trash**: deleted capsules, kept so they can be restored.

Limits on sizes and counts are in `LIMITS` (`src/shared/model.ts`). A board is capped at
5 MB.

The board is a single document rather than rows because it is small, always loaded
whole, and changed by small operations. Rows would only pay off for cross-project
queries, which come with the source library (lot 2).

### Tables

| Table | Holds |
|---|---|
| `user`, `session`, `account`, `verification` | Owned by Better Auth. |
| `project` | Title, owner, board state, version, a cached summary for the project list, soft-delete date. |
| `op_log` | Every applied operation: `(project_id, version)` primary key, and op id unique per project. |
| `project_member` | Role per user (`owner`, `editor`, `viewer`); `via_link_id` is set when the person joined through a link. |
| `share_link` | At most one live link per project, with its role. |
| `project_invite` | Email invitations: a **hash** of the token, the role, and an expiry after 14 days. |
| `upload` | Image files, stored on disk under `DATA_DIR/uploads/<project>/`. |

## Sync

The server holds the truth, and clients are optimistic.

1. Every change is an **operation** (`Op` in `src/shared/ops.ts`): add, update, move or
   delete a capsule or a topic, or restore a capsule from the trash.
2. `applyOp(board, op, meta)` is **deterministic**: it reads no clock and draws no
   random number, and it sorts with an id tie-break. The same operations on the same
   board give the same board everywhere. When an operation changes nothing, it returns
   the same object.
3. The client applies an operation locally at once, adds it to a pending queue, and
   sends the queue with `POST /api/projects/:id/ops {since, ops}`.
4. Inside one transaction, the server normalizes each operation (validates it and fills
   in missing ids), applies it, bumps the version and appends it to `op_log`. An op id
   that was already applied is skipped, so a retry after a lost response does no harm.
5. The server answers with the results and the log entries since the client's version.
   The client rebuilds its view in two steps: it applies those entries to its copy of
   the server board, then applies the operations still pending on top.
6. Other clients learn about a new version over **Server-Sent Events**
   (`GET /api/projects/:id/events`) and pull the entries they are missing.
7. If a client is more than 500 versions behind, the server answers `reset`, and the
   client reloads the whole board.

The last server board and the pending queue are kept in `localStorage`, so the app
opens and accepts edits offline. They are sent when the connection comes back, with
backoff between retries.

Conflicts resolve as last-writer-wins per field, in server order. That is enough for a
board where people mostly touch different capsules. Rich-text co-editing, planned for
lot 4, will need a CRDT for the text itself (Yjs is the likely choice), not this log.

## Access

Each request resolves a role for the project:

1. A **member** row gives `owner`, `editor` or `viewer`.
2. Otherwise a **share token** (header `x-share-token`, or `?share=`) gives the link's
   role. An anonymous visitor is always a viewer, even on an edit link: editing through a
   link needs an account.
3. Otherwise the answer is 404, so a project's existence is not revealed.

Joining through a link (`POST /api/share/:token/join`) records the member with
`via_link_id`. Turning the link off deletes it, and the database cascade removes
everyone who joined through it. Direct members are never downgraded by a link.

An invitation is bound to the invited email address. Only the account with that address
can accept it, and when email delivery is configured, that address must be verified.
Accepting an invitation never lowers an existing role.

Only the owner manages sharing in lot 1.

## Auth

[Better Auth](https://www.better-auth.com) owns accounts, sessions, password reset,
email verification, sign-in links and social providers. Its tables are migrated by its
own migrator, run by `npm run db:migrate` before paperclip's numbered migrations.

- Email verification is required only when `SMTP_URL` is set. Without email delivery,
  nobody could ever verify.
- `SIGNUP=invite-only` blocks account creation in a `user.create.before` hook unless the
  email is in `ALLOWED_EMAILS` or has a pending invitation.
- Deleting an account first removes the uploads of the projects it owns. The projects
  themselves go through the database cascade.

## Security

- **Same-origin writes**: every mutating `/api` request with an `Origin` header other than
  `APP_URL` gets a 403. On top of that, Better Auth's session cookies default to
  `SameSite=Lax`.
- **Uploads**: only PNG, JPEG, GIF, WebP and AVIF, checked by content type, and served
  with `nosniff`. SVG is refused because it can carry scripts.
- **Headers**: `X-Content-Type-Options: nosniff`, `Referrer-Policy` and
  `X-Frame-Options: DENY` on every response. There is no Content-Security-Policy yet
  (follow-up).
- **Rate limits**: Better Auth limits sign-in attempts per client address. Invitations are
  limited to 40 per hour per user, in memory. The client address is the socket address,
  or `X-Forwarded-For` when `TRUST_PROXY=true`.
- **Secrets**: `AUTH_SECRET`, or a random secret generated once into `DATA_DIR/secret`
  with mode 0600.

## Migrations

`npm run db:migrate` (`src/server/migrate.ts`) runs Better Auth's migrations, then the
numbered SQL migrations in `src/server/migrations.ts`, recorded in `_migration`. Running
it again changes nothing. The server never migrates on boot: it refuses to start on a
database that was never migrated.

To add a migration, append an entry with the next number. Never edit one that has shipped.

## Limits of this design

These are deliberate for lot 1. Each lifts when the need is real.

- **One process.** Live events go through an in-memory hub (`src/server/hub.ts`), and
  the invitation rate limit is in memory too. Running two instances needs a shared bus
  (Redis or Postgres `LISTEN`/`NOTIFY`) and a shared limiter.
- **SQLite.** In WAL mode it takes far more traffic than a writing tool sees. Postgres
  becomes worth it with several instances or managed backups.
- **Whole-board documents.** Fine up to the 5 MB cap. Larger projects would need the board
  split by topic.
- **Soft delete without purge.** Deleted projects stay in the database. A purge job is a
  follow-up.
