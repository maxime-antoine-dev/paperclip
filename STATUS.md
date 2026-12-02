# Status

| Lot | Scope | State |
|---|---|---|
| 1 | Foundation: accounts, projects, board, live sync, offline, PWA, sharing, import and export, Docker | **Done**, not yet deployed anywhere |
| 2 | Sources and documents: drag and drop, source library sorted by kind, import from past AI conversations with a preview, JSON export and import of sources | Proposed |
| 3 | AI: own keys, Ollama, Sign in with ChatGPT, MCP connector, project chat, source formatting | Proposed |
| 4 | Writing: redact mode (capsules and running text kept in step), a redacted text per capsule, section and full drafts, built-in and custom prompts, presets with their own export modes | Proposed |
| 5 | Working together: friends and their source libraries, comments, presence, activity, ownership transfer | Proposed |
| 6 | Everyday comfort: undo, views, tags, languages | Proposed |
| 7 | The public server: free, no billing; deployment on the owner's server, quotas and abuse limits, email, terms, admin, CSP, monitoring, backups | Proposed |
| 8 | Data and charts: graph capsules from CSV or JSON, table steps, a graph maker with kinds that fit the data, columns to roles, colours, interactive charts, AI chart help | Proposed |
| 9 | Publishing online: a public link to a finished piece, with interactive charts, as a snapshot you republish, safe to show strangers | Proposed |
| 10 | An API and a web app, on CQRS: a NestJS API with commands and queries, TypeORM on SQLite, OpenAPI, and the React app typed from it; a refactor with no change for users | Proposed |

Next: lot 10, carrying lot 2's work so far, then the rest of lot 2, then lot 3, lot 8,
lot 4 and lot 9. Decisions so far are listed in
[docs/brainstorm.md](docs/brainstorm.md#decided).

The scope of each proposed lot is in [docs/brainstorm.md](docs/brainstorm.md).

## Lot 1: what was verified

- `npm run check` passes: type-check, 25 tests, production build.
- The tests cover the operations (determinism, no-ops, validation, trash) and the
  importer. That includes the real 100-capsule board of the original project, which
  imports with no warnings. They also cover the HTTP API: access isolation, sync with
  dedup and replay, link sharing, invitations bound to an email address, owner-only
  management, uploads (SVG refused), import and export, deletion, cross-site refusal and
  invite-only signup.
- In a desktop browser against `npm run dev`, these worked: sign-up, importing the
  original board with its 11 images, live sync between two tabs, drag and drop with the
  mouse, the share dialog, the anonymous read-only link, light and dark themes, and the
  phone layout in a 390 px frame.
- `npm run db:migrate` run twice: the second run changes nothing.
- The production server without Docker (`npm run build`, then migrate and start with
  `NODE_ENV=production`) serves the API, the app at any path, the service worker and the
  manifest, with long-lived caching on `/assets` only.

## Lot 1: what was not verified

- Real email through `SMTP_URL`. Only the terminal fallback was tried.
- GitHub and Google sign-in. No OAuth app has been registered.
- Touch drag and drop, and installing the app, on a real phone or tablet.
- Accepting an invitation through the web pages. The API tests cover the endpoint.
- The Docker image on its default `node:24` base. Docker Desktop on the dev machine
  hung pulling it. The same Dockerfile was built and run with
  `--build-arg NODE_IMAGE=node:22.14.0-bookworm-slim`, plus
  `NODE_OPTIONS=--experimental-strip-types`, which Node 22.14 needs. That run covered the
  migrations, a sign-up, creating a project, data and session surviving a restart, running
  as the `node` user, a *healthy* health check, and a clean stop. `docker compose up` itself
  was not run.

## Follow-ups (out of lot 1)

Known gaps. Each one is a decision, not an oversight.

- **No purge of deleted projects.** A deleted project is hidden, and stays in the
  database and on disk. A purge job after a grace period can come with the hosted
  service (lot 7). It needs a decision on how long to keep data.
- **No storage quota per account.** Uploads are capped per file (`MAX_UPLOAD_MB`), not per
  account. It matters once strangers use the free public server, which shares a machine
  with other projects, so it comes with lot 7, before the public launch.
- **One process only.** Live events and the invitation rate limit are in memory. That is
  fine for one server. A shared bus is needed only to run several instances (lot 7).
- **SQLite only.** It is enough for one server, and Postgres is wanted only with
  scale-out (lot 7).
- **Only the owner manages sharing, and ownership cannot be transferred.** This is lot 5,
  once there is a real request for it.
- **No comments, no commenter role.** Lot 5.
- **No Content-Security-Policy.** The app has no inline scripts, so a strict policy is
  easy. It was left for lot 7 so it can be tested against the hosted setup, including the
  service worker and image URLs.
- **One JavaScript bundle (139 KB gzipped).** Splitting it by route is not worth doing
  until the editor of lot 4 adds weight.
- **Capsule images are the only uploads.** Documents come with the source library (lot 2).
- **AI requests are stored but nothing runs them.** The field is imported from the
  original board and editable, and lot 3 runs it.
- **Conflict resolution is last-writer-wins per field.** That is enough for capsules.
  Draft text in lot 4 will need a CRDT.
- **The import keeps the original kinds and statuses.** They match the original board
  exactly. A board from elsewhere with unknown values falls back to *idea* and *new*, with
  a warning, rather than adding a mapping screen.
- **No link to the source code inside the app.** The AGPL asks anyone running a modified
  copy as a service to offer its source to their users. A "Source code" link in the
  settings, read from configuration, would make that easy for forks. It is small and can
  come with the next lot that touches the settings page.
- **Two "Sign in" buttons for anonymous viewers of a shared link**, one in the header and
  one in the banner. This is cosmetic, and left for the design pass.
