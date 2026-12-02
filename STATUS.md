# Status

| Lot | Scope | State |
|---|---|---|
| 1 | Foundation: accounts, projects, board, live sync, offline, PWA, sharing, import and export, Docker | **Done**, not yet deployed anywhere |
| 2 | Sources and documents: drag and drop, source library sorted by kind, import from past AI conversations with a preview, JSON export and import of sources | **Done**, not yet deployed anywhere |
| 3 | AI: own keys, Ollama, Sign in with ChatGPT, MCP connector, project chat, source formatting | Proposed |
| 4 | Writing: redact mode (capsules and running text kept in step), a redacted text per capsule, section and full drafts, built-in and custom prompts, presets with their own export modes | Proposed |
| 5 | Working together: friends and their source libraries, comments, presence, activity, ownership transfer | Proposed |
| 6 | Everyday comfort: undo, views, tags, languages | Proposed |
| 7 | The public server: free, no billing; deployment on the owner's server, quotas and abuse limits, email, terms, admin, CSP, monitoring, backups | Proposed |
| 8 | Data and charts: graph capsules from CSV or JSON, table steps, a graph maker with kinds that fit the data, columns to roles, colours, interactive charts, AI chart help | Proposed |
| 9 | Publishing online: a public link to a finished piece, with interactive charts, as a snapshot you republish, safe to show strangers | Proposed |
| 10 | An API and a web app, on CQRS: a NestJS API with commands and queries, TypeORM on SQLite, OpenAPI, and the React app typed from it; a refactor with no change for users | **Done**, not yet deployed anywhere |

Next: lot 3, then lot 8, lot 4 and lot 9. Decisions so far are listed
in [docs/brainstorm.md](docs/brainstorm.md#decided).

The scope of each proposed lot is in [docs/brainstorm.md](docs/brainstorm.md).

## Lot 2: the boundary

Fixed before any code was written. Scope that shows up during the lot goes on the
follow-up list below, not into the diff.

**In:**

- **The source library**: one per account, with citation fields, a private note, a "to
  check" note, tags, at most one stored document, and the **Hide from friends** checkbox
  (stored now, read by lot 5). Sources are grouped by kind with counts. They filter by
  year, by the projects that cite them, by tag and by "to check", and the library has
  search.
- **The kind is guessed on entry** from the DOI, ISBN, link and file type. A weak guess is
  marked as unsure, so lot 3 knows which ones to settle. Anyone can change the kind.
- **Capsules point to a source** with a locator (a page, a timestamp). People in a project
  see the sources its capsules cite, but not the owner's notes.
- **Drag and drop**: files and links dropped on the board or on a topic each become a
  source in the dropper's library and a capsule pointing to it. An "Add documents" button
  does the same on phones.
- **Import from past AI conversations**: three prompts to copy, a published and versioned
  format, forgiving parsing, and a preview. In the preview you untick items, fix fields,
  pick where they go (library only, a project and topic, or a new project), see
  duplicates and sources with no identifier, and choose whether everything arrives marked
  "to check". Library exports go through the same preview.
- **JSON export and import**: the whole library or a selection, and a project with its
  sources (board format version 2; version 1 files still import). The account export
  includes the library.
- **Duplicate detection** by DOI, ISBN, link and identical file. The preview needs it.
  Dropping a file or link you already have reuses your source.

## Lot 2: what was verified

- `npm run check` passes: type-check, lint, 107 tests, the production build, and the
  OpenAPI file and web types are current. The lot 2 tests cover the source rules
  (`core/test/sources.test.ts`), the import format (`core/test/exchange.test.ts`),
  citations in operations (`core/test/ops.test.ts`), the HTTP routes (the lot 2 block of
  `api/test/api.test.ts`), and the document swap
  (`api/src/sources/source-documents.service.spec.ts`).
- **The document defect is fixed.** Replacing or removing a document renames the old file
  aside, writes the row, and only then deletes it; if the row fails, the old file is put
  back. The new spec makes the write fail and checks the file on disk each time. Changes
  to one document now run one after the other, so two overlapping ones (a replace and a
  remove) cannot put back each other's files; the spec checks the order.
- **In a browser** (headless Chrome against `npm run dev`, two accounts and a link visitor),
  24 checks pass with no console errors:
  - the Library link in the header, the empty library;
  - adding a source by hand (kind guessed from the ISBN), and one with a PDF (titled from
    the file, kind unsure, then confirmed), the document served;
  - replacing, removing and attaching a document from the source panel;
  - editing tags, the private note and "to check";
  - the library grouped by kind with counts, and the kind, search, tag and "to check"
    filters;
  - a duplicate ISBN flagged while typing;
  - dropping files on a topic and links on the inbox: a source and a citing capsule each,
    with the capsule kind from the source kind, and a refused `.exe` reported by name;
  - dropping a link you already have, and **Add documents** with a file you already have:
    both reuse your source;
  - a link dropped on a text field left to the field, and a drag that starts on the page
    adding nothing;
  - citing a source from the capsule form with a locator, and adding a new source from the
    picker and citing it at once;
  - board search finding a capsule by its source's author;
  - a link visitor reading the citation and opening the document, without seeing the
    owner's note or "to check";
  - a member seeing whose library a source comes from, citing a source the project cites,
    and not seeing the owner's other sources;
  - **live**: the owner renames a source, and the member's open panel follows;
  - importing a chatbot answer (with text around a code fence): the *whole project* prompt,
    the preview flagging a source with no identifier and a duplicate, fixing a link,
    leaving a source out, a new project created with its topic, capsules marked "to check",
    and the duplicate reused;
  - importing into the open project from its menu, after going back to the answer (still
    there), the capsule arriving live;
  - exporting the library, and importing that file back with no copies;
  - selecting sources for a partial export, deleting a source;
  - the library offline, from the copy on the device.
  
  The run found three bugs, all fixed: the add-source dialog opened from the capsule
  form also submitted the capsule (React passes events up through portals); re-importing
  your own export would have copied sources with no DOI, ISBN or link; and on a phone the
  new **Add documents** button pushed the project menu onto a second line.
- **A code review** of the lot found eight problems, all fixed:
  - the document swap needed one change at a time per document;
  - the page's drop guard stopped links from being dropped into text fields;
  - links and images dragged from the page itself became sources;
  - "Change the text" in the import lost the pasted answer;
  - the import preview's Year field refused negative years;
  - the progress count included refused files;
  - the topic highlight flickered in Safari and Firefox;
  - the import was offered to someone viewing through a link (only members can import).
- **The first 23 checks pass against `docker compose up`** (before the review fixes, which
  touch the web app only and the document service). Through nginx, a 25 MB document
  is stored, and a 32 MB one gets the API's `TOO_LARGE` answer, not an nginx error page
  (nginx allows 40 MB, `MAX_BODY_SIZE`).
- Screenshots of the library, the import preview and the board were checked at desktop
  width and at 390 px.

## Lot 2: what was not verified

- **Real drags from outside the browser.** The checks dispatched drop events carrying files
  and links; dragging from Finder or Explorer, or a link from Safari's or Firefox's address
  bar (Firefox also sends its own link type), was not tried.
- **Real chatbot answers.** The three prompts were not pasted into ChatGPT or Claude. The
  reader was tested on hand-written answers in the shapes chatbots use.
- **Copying a prompt** to the clipboard (headless Chrome has no clipboard).
- **Add documents on a real phone**, and the library on one. The phone layout was checked
  at 390 px in desktop Chrome.

## Lot 10: what was verified

- `npm run check` passes: type-check of the three workspaces, ESLint on the API, 101 tests,
  the production build, and the OpenAPI file and web types are current.
- **Same routes, same answers.** The 25 HTTP tests of lots 1 and 2 were moved to `fetch`
  against a real server before anything else changed, and pass unchanged against the
  NestJS API. All 38 routes of the old server are served, at the same paths.
- **The guardrails fail when broken**: a controller importing a service, an inline ESLint
  disable, a transaction opened another way, an entity that disagrees with the migrated
  schema, and `Date.now()` in `core/`. Each was tried.
- **A lot 2 database opens as it is.** A database made by the old lot 2 server (an
  account, a project with a capsule citing a source, a document, an image, an invitation,
  a link) was migrated by the new API: the only schema change is TypeORM's own
  `typeorm_migration` table, and a second run changes nothing. The new API then answered
  the project, the board, the library, the project's sources, the sharing state and the
  project list exactly as the old server did (compared field by field), served the same
  document and image bytes, accepted the old session cookie, and applied a new operation
  on top of the old log.
- The original 100-capsule board imports with no warnings (`core/test/importer.test.ts`,
  run next to that project).
- **In a browser** (headless Chrome, two accounts and an anonymous visitor), against
  `npm run dev` and again against `docker compose up`: sign-up, the project list (also
  offline, from the copy on the device), creating a project, adding a capsule with an
  uploaded image, renaming, the share dialog (invite, the manual invitation link, resend,
  turning the link on and changing its role, changing a member's role), accepting an
  invitation through the invitation page, the anonymous link view, **live sync** between
  two people, an **offline edit sent on reconnect**, leaving a project and deleting one. No
  console errors. This run found two bugs, both fixed: the web app's API folder was caught
  by the dev proxy, and the share dialog read the link switch after React had reset it.
- **Docker**: both images build on their default bases (`node:24-bookworm-slim`,
  `nginx:1.28-alpine`). `docker compose up` migrates, then both health checks turn
  healthy. nginx serves the app at any path, the service worker and the manifest with
  `no-cache`, `/assets` with a year of caching, gzip, the security headers, and forwards
  `/api` with live events unbuffered. A cross-site write gets `CROSS_SITE`. Data and the
  session survive `docker compose down` and `up`. The API runs as the `node` user, and
  stops in half a second.
- `npm run dev`: the API rebuilds and restarts on change, and Vite passes `/api` to it.

## Lot 10: what was not verified

- Real email through `SMTP_URL`, sign-in links, and GitHub and Google sign-in inside the
  NestJS API. Better Auth's handler is mounted as before and the password routes work;
  these were never tried, as in lot 1.
- Running behind a separate HTTPS reverse proxy.
- Importing a board file with images through the web dialog. The API import is tested.
- Deleting an account through the settings page. The API path is tested.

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

## Follow-ups (out of lot 2)

Known gaps. Each one is a decision, not an oversight.

- **BibTeX, RIS and CSL-JSON.** They are separate formats with their own quirks. The JSON
  format comes first and the others map onto it, so this is a deliberate item of its own.
- **A document viewer, with highlights turned into quote capsules.** It needs a PDF
  renderer (pdf.js), which would roughly double the bundle. That calls for splitting the
  bundle by route first, which lot 1 already deferred.
- **Phone share target, web clipper, email in.** Each one is a new entry point with its own
  surface (the PWA manifest, a browser extension, an inbound mail server). None blocks the
  library.
- **Documents are not inside JSON exports.** An export lists each document's name, type and
  size, but not its content. Carrying the files needs a zip export.
- **Dropped links keep their address as the title.** Fetching the page title means the
  server calls arbitrary addresses, which needs protection against requests to internal
  networks. Lot 3's "format this source" fills in the fields instead.
- **Free-text sources on older capsules stay as text.** Turning "Smith 2019, Nature" into a
  library source means parsing citations, which is lot 3's "format this source".
- **A collaborator's source cannot be copied into your own library.** That is the same
  feature as copying a friend's source, so it comes with lot 5.
- **Project exports skip the preview.** They carry history, statuses and a trash, which
  the preview does not show or edit. Their sources are still matched against your library,
  and duplicates are reused.
- **No storage quota per account** (already a lot 7 item). Documents make it more pressing:
  a document can be up to `MAX_DOCUMENT_MB`.
- **Sources cannot be added or changed offline.** Board changes queue on the device;
  sources may carry a file, and queueing files means keeping them on the device
  (IndexedDB) until the connection is back. Dropping a file offline says so and adds
  nothing. Worth it if people collect material without a connection.
- **The same source twice in one import file becomes two sources**, unless it is already
  in your library. Chatbots rarely repeat a reference, and merging them needs a choice in
  the preview.
- **Dropping files on the library page does nothing.** Use **Add source**, or drop them on a
  board. Small, and it fits the design pass.
- **Board chips do not show that a capsule cites a source**: the panel does. A mark on the
  chip belongs to the design pass, with the other marks.

## Follow-ups (out of lot 10)

Known gaps. Each one is a decision, not an oversight.

- **better-sqlite3 stays on 12.** TypeORM 0.3's peer range stops at 12, and npm overrides
  do not reach peer ranges. Move to 13 when TypeORM allows it.
- **TypeORM 1.x.** A major upgrade with its own migration guide, kept apart from this
  refactor so the two cannot hide each other's bugs.
- **`npm audit` reports 5 moderate findings**, all in `glob` and `minimatch`: under TypeORM
  0.3, which paperclip never asks to glob (entities and migrations are listed by hand), and
  under `workbox-build`, which runs only when the app is built. The fixes are TypeORM 1.x
  and a major `vite-plugin-pwa` release, each its own step.
- **openapi-typescript wants TypeScript 5.** The repo uses TypeScript 6 (`@nestjs/swagger`
  accepts 5 or 6, and typescript-eslint loads TypeScript's JavaScript API, which TypeScript
  7 does not have yet), and
  npm installs TypeScript 5.9 beside it for the type generator only. Revisit when
  openapi-typescript supports 6 or 7.
- **A busy database answers 500.** SQLite waits up to 5 seconds for a lock, then fails.
  A `DATABASE_BUSY` 503 that clients retry is worth adding when lot 7 puts real traffic on
  one server.
- **Nest logs every route at start-up.** Harmless, and noisy in `npm run dev`. A quieter
  logger can come with lot 7's monitoring.
- **The client address behind a second proxy.** The `web` container sends the address it
  sees, so behind Caddy or Traefik every visitor shares the proxy's address for sign-in
  rate limits. nginx's `real_ip` settings fix it, and they depend on the hosting, so they
  come with lot 7's deployment.
- **The API image is 650 MB.** It carries the whole production `node_modules`. A slimmer
  image (pruning, a distroless base) is not worth it before lot 7 deploys it.
- **The JavaScript bundle is 152 KB gzipped** (139 KB in lot 1): lot 2's code, TanStack
  Query and the typed client. Splitting by route is still left for when lot 4's editor adds
  weight.
- **A request that changed nothing can still announce a new version.** `ApplyOpsCommand`
  and `ApplyImportCommand` compare with a version read before their transaction, so a write
  landing in between makes them publish `BoardChangedEvent`. Clients then pull and find
  nothing new. Harmless, so it waits for a reason to touch that code.
- **The migrator's DataSource is not in the transaction guardrail.** It is safe because
  migrations run alone, before the API starts, and the serializer patches every
  `EntityManager` once installed. Worth a line in the guardrail when lot 3 adds a job
  runner.
- **The project list refetches when the tab becomes visible**, not on every window focus as
  before (TanStack Query's default). Switching back to a visible window no longer refreshes
  it; switching tabs does.
