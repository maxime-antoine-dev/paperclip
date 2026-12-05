# Architecture

paperclip is an API and a web app, with one SQLite file. This page explains how the
pieces fit together and why. The code is the authority, and each module's README is the
authority for that module: if this page and the code disagree, the code wins, and this
page is fixed in the same change.

## Layout

One repository, three npm workspaces:

| Folder | Runs on | Holds |
|---|---|---|
| [`core/`](../core/README.md) | API and browser | The board model, its operations, the importer, the source rules and the exchange format. No I/O. |
| [`api/`](../api/src) | Node | The NestJS API: one folder per module under `api/src/`, each with its README. |
| [`web/`](../web/README.md) | browser | The React app: pages, the board, the sync client, the typed API client, styles. |

`core/` is plain TypeScript with erasable syntax only (no enums, no parameter
properties). Vite and Vitest use its sources, and the API loads its build (`core/dist`,
ES modules, loaded from the CommonJS API through `require`).

The API is built by `tsc` (NestJS needs decorators and their metadata, which Node's type
stripping does not run). The web app is built by Vite.

## The API

### Modules, commands and queries

Each domain module lives in `api/src/<module>/`: `projects`, `board`, `sharing`,
`uploads`, `sources`, `exchange`, `accounts`, `ai`, `writing`, `publishing`, `friends`, `comments`,
`activity`, `search`, `moderation`, `mcp`, `auth`, `health`, plus
`live-events`, `mail` and `quota`, which other modules use. Writes are **commands** and reads are **queries**
([`@nestjs/cqrs`](https://docs.nestjs.com/recipes/cqrs)), one folder per use case:

```
api/src/sharing/
  commands/create-invite/create-invite.command.ts   the input
  commands/create-invite/create-invite.handler.ts   the use case
  queries/get-sharing/...
  events/project-access-changed.event.ts
  entities/  dto/  sharing.controller.ts  sharing.service.ts  README.md
```

- **Controllers only dispatch.** A controller turns HTTP into a command or a query and
  sends it on the bus. It never calls a service or touches the database. ESLint's
  `no-restricted-imports` enforces it, and
  `api/src/common/controllers-dispatch.guardrail.spec.ts` fails on an inline disable. The
  live events route is the one exception, listed in `api/eslint.config.mjs` with its reason.
- **Access is checked first.** Most handlers start with `ProjectAccessService.check`,
  which answers 404 without access. The three upload routes check it with guards instead
  (`SignedInGuard`, `ProjectRoleGuard(min)` in `api/src/projects/project-role.guard.ts`),
  so a file is refused before its body is read.
- **Side effects are events.** A handler publishes an event (`ProjectRenamedEvent`,
  `BoardChangedEvent`, `ProjectAccessChangedEvent`, ...). `LiveEventsHandler` turns them
  into the Server-Sent Events open boards listen to. Removing an account's files is the
  exception: it is a command Better Auth awaits before deleting the account, because the
  files must go before the rows that point to them.
- **Inputs** are `class-validator` DTOs, and responses are DTO classes. Both carry
  `@ApiProperty`, which is how the OpenAPI file describes every route
  ([docs/API.md](API.md)).

### Transactions

TypeORM on SQLite hands every transaction the same connection. Two transactions that
overlap in time would interleave their statements and lose writes. So:

- **Every transaction goes through `dataSource.transaction`**, which
  `api/src/database/transaction-serializer.ts` runs one at a time. A guardrail test
  (`transactions-serialized.guardrail.spec.ts`) fails on any other way to open one.
- **A transaction body awaits the database and nothing else.** Files are read, written
  and removed outside it, before or after.
- **Correctness that must survive a race lives in the SQL**: the op log's primary key
  `(project_id, version)`, op ids unique per project, and unique link and invitation
  tokens.

### The database

| Table | Holds |
|---|---|
| `user`, `session`, `account`, `verification` | Owned by Better Auth. |
| `project` | Title, owner, board state, version, a cached summary for the project list, soft-delete date. |
| `op_log` | Every applied operation: `(project_id, version)` primary key, and op id unique per project. |
| `project_member` | Role per user (`owner`, `editor`, `viewer`); `via_link_id` is set when the person joined through a link. |
| `share_link` | The project's link, with its role. Turning it off deletes it. |
| `project_invite` | Email invitations: a **hash** of the token, the role, and an expiry after 14 days. |
| `upload` | Capsule images, stored on disk under `DATA_DIR/uploads/<project>/`. |
| `source` | The source library (lot 2): one row per source, with its citation fields, notes, tags and at most one document, stored under `DATA_DIR/sources/<owner>/`. |
| `project_source` | The sources a project's capsules point to, kept in step with the board on every change, so members can open what the project cites without seeing the rest of the library (lot 2). |
| `writing_prompt` | Writing prompts people wrote (lot 4): private to their owner, or shared with one project, whose members can run them. The built-in prompts are in core. |
| `publication` | A project's published piece (lot 9): its public id and slug, audience, the snapshot (null once unpublished), and the version that names its files under `DATA_DIR/published/<id>/<version>/`. |
| `_migration`, `typeorm_migration` | Which migrations ran. |

The entities in `api/src/*/entities/` describe these tables, and
`schema-matches-entities.guardrail.spec.ts` fails when an entity and the migrated schema
disagree.

### Migrations

`npm run db:migrate` (`api/src/migrate.ts`) runs Better Auth's migrations, then
TypeORM's (`api/src/migrations/`). Running it again changes nothing. The API never
migrates on boot: it refuses to start on a database with a pending migration. The Docker
image runs the migrations each time the container starts, before the API.

The first TypeORM migration, `Baseline1796169600000`, applies the numbered SQL
migrations of lots 1 and 2 (`api/src/database/legacy-migrations.ts`) that a database has
not run yet, recorded in `_migration` as before. A database made before lot 10 therefore
opens as it is, with no data move. To change the schema, add a new TypeORM migration and
change the entity in the same commit. A migration that has shipped is never edited.

### Middleware

Before Nest's own pipeline, `api/src/app.factory.ts` runs, in order: the security
headers, the same-origin check on writes, Better Auth's handler for `/api/auth/*`, the
JSON body parser (10 MB), and the session middleware, which puts the signed-in person on
the request. Then come the guards, the validation pipe, the handler, and the exception
filter that turns every error into `{ error, code }`.

## Data model

A project is one **board**, stored as a JSON document in `project.state`:

- **topics**: ordered sections of the piece. The `inbox` topic always exists and comes first.
  Since lot 36 a topic may have its own title in the piece (`heading`), a hidden heading
  (`hideHeading`) and start a new page (`newPage`); `moveTopic` takes `before` (a topic,
  or null for the end) as well as one place up or down (`dir`).
- **capsules**: one piece of material each. A capsule has a kind (event, quote, picture,
  study, external, analysis, figure, text, idea), a status (new, todo, progress, ready,
  written), text fields, an optional image, a "to check" flag, an optional request for
  AI help, and a short history. Since lot 2 it may point to a library source, with a
  locator such as a page; capsules saved before lot 2 have neither field. Since lot 4 it
  may hold its written `text` (a small Markdown), since lot 8 a `chart`, and since lot 6
  `tags` (up to 20, kept as typed, compared without case) and a `date` (`YYYY`,
  `YYYY-MM` or `YYYY-MM-DD`). Capsules without them have neither field. Lot 36 added a
  figure's `caption`, a `connector` (how it follows from the capsule before, never
  printed), and `keep` and `wrap` in its `display`.
- **writing** (lot 4): the project's preset (how the piece is laid out and exported), its
  citation style, a style for the AI and a target length, and since lot 6 the piece's
  `language` (en, fr, de, es, it, nl, pt). A board saved before lot 4 has none and reads as
  the blank preset with notes. One saved before lot 6 has no language until one is chosen:
  it reads as English, and its AI still writes in the language of the material. Changing
  another setting, undoing, or importing such a board keeps it that way. Lot 36 added the
  front matter, `subtitle`, `authors` and `abstract`, each absent until set; since lot 37
  `authors` is a list of `{name, affiliation}` (a lot 36 line of text reads as one author).
- **trash**: deleted capsules, kept so they can be restored.

Limits on sizes and counts are in `LIMITS` (`core/src/model.ts`). A board is capped at
5 MB.

The board is a single document rather than rows because it is small, always loaded
whole, and changed by small operations. Sources are rows, because they are shared across
projects. Comments (lot 5) are rows too, `comment`, pointing at a capsule by its id: they
are talk about the board, not the board, so they stay out of its log and its exports.
Friends are two tables, `friend_request` and `friendship`, one row per pair.

## Sync

The API holds the truth, and clients are optimistic.

1. Every change is an **operation** (`Op` in `core/src/ops.ts`): add, update, move or
   delete a capsule or a topic, or restore a capsule from the trash.
2. `applyOp(board, op, meta)` is **deterministic**: it reads no clock and draws no
   random number, and it sorts with an id tie-break. The same operations on the same
   board give the same board everywhere. When an operation changes nothing, it returns
   the same object. `core/test/determinism.test.ts` fails on a clock, randomness or
   locale-dependent sorting anywhere in `core/`, except in `newId`.
3. The client applies an operation locally at once, adds it to a pending queue, and
   sends the queue with `POST /api/projects/:id/ops {since, ops}`.
4. `ApplyOpsCommand` normalizes each operation in one transaction (validates it and fills
   in missing ids), applies it, bumps the version and appends it to `op_log`. An op id
   that was already applied is skipped, so a retry after a lost response does no harm.
   Then it publishes `BoardChangedEvent`.
5. The API answers with the results and the log entries since the client's version.
   The client rebuilds its view in two steps: it applies those entries to its copy of
   the server board, then applies the operations still pending on top.
6. Other clients learn about a new version over **Server-Sent Events**
   (`GET /api/projects/:id/events`) and pull the entries they are missing.
7. If a client is more than 500 versions behind, the API answers `reset`, and the
   client reloads the whole board.

The last server board and the pending queue are kept in `localStorage`, so the app
opens and accepts edits offline. They are sent when the connection comes back, with
backoff between retries.

**Presence** (lot 5) rides the same stream: it opens with `hello` and the stream's
connection id, the app says which capsule and view it has open with
`PUT /api/projects/:id/presence`, and every change sends `presence`, who else is there,
to the room. It lives in memory with the streams and is never stored. Comments changing
send `comments`, and the app refetches them.

**Undo** (lot 6) is made of ordinary operations. When the tab dispatches an operation,
`inverseOf(before, op, after)` (`core/src/undo.ts`) computes the operations that put the
board back: an edit sets the old values, a move moves back before the same neighbour, a
delete restores to the same place, an add goes to the trash. Operations dispatched in the
same task are one step. Undoing dispatches the inverse, which syncs, logs and merges like
any change, and its own inverse becomes the redo step. An inverse that no longer applies
(someone else deleted the capsule) is refused by `applyOp` like any stale change, and the
step is dropped with a message. Undo is per tab and forgets on reload; typing in a field
keeps the browser's own undo.

Conflicts resolve as last-writer-wins per field, in server order. That is enough for a
board where people mostly touch different capsules. Rich-text co-editing, planned for
lot 4, will need a CRDT for the text itself (Yjs is the likely choice), not this log.

## The web app

- **It talks to the API only over HTTP**, through `client` in `web/src/server/client.ts`:
  openapi-fetch, typed from `web/src/server/schema.d.ts`, which `npm run openapi:export`
  generates from the API's OpenAPI file. A route or a payload the API does not have does
  not compile.
- **TanStack Query** holds server state outside the board: the project list, sharing,
  invitations, the source library and the sources a board cites. The project list and
  the library are also kept on the device, so they show offline.
- **The board keeps its own sync engine** (`ProjectSync`, `web/src/lib/sync.ts`), as
  described above. A request cache does not fit optimistic operations with a queue.
- **Files and links brought to a board** become sources first, then capsules: each file or
  link is sent to `POST /api/sources` with `reuse`, and a capsule citing the source comes
  back as an ordinary `addCapsule` operation. Sources need a connection; the capsules then
  sync like any other change.
- **Imports are read in the browser.** Core's `readImport` turns a chatbot's answer or a
  library file into a draft, the preview edits it, and `POST /api/import` receives only
  what was kept. The format is in [import-format.md](import-format.md).
- **Views of the board** (lot 6): the project page shows the same board as the board, a
  list by topic, a table sorted by any column, a timeline of the dated capsules, or the
  writing view, with one search and one set of filters (core's `parseQuery` and
  `capsuleMatches`: every word, and `#tag` by its start). The view is in the address
  (`?view=`), and `?capsule=` opens one capsule, which is how a search hit links to it.
- **Search across projects** (lot 6) is a query, `GET /api/search?q=`, that reads the
  boards of every live project the person is a member of and runs the same matcher. A
  person's projects are few and small, so there is no index.
- **The interface's language** (lot 6) is English or French: every sentence goes through
  `t('English text', vars)` (`web/src/lib/i18n.ts`), whose key is the English itself; the
  French is in `web/src/i18n/fr/`, one file per part of the app. `web/test/i18n.test.ts`
  parses the app with the TypeScript parser and fails on a sentence without its French,
  a French line no code uses, a lost placeholder, or English left on screen outside
  `t()`. The interface opens in English whatever the browser's language (lot 13); French
  is chosen in Settings, kept on the device (outside what signing out clears) and applied
  by reloading, so `t()` can run anywhere, even at module level. Dates and sorting use
  `Intl` with that language. The server's messages stay English.
- **Accessibility** (lot 13) is built into the shared parts rather than added per page:
  one live region (`announce()` in `web/src/components/ui.tsx`) that each open dialog
  repeats, because a modal dialog hides the rest of the page from screen readers; panels
  that give focus back to what opened them; menus, radio groups and tabs driven by the
  arrow keys; and capsules moved from the keyboard with the same `moveCapsule` operation
  as a drag. `web/test/a11y.test.ts` reads the app with the TypeScript parser and fails on
  a control that shows only an icon and has no name. The details are in
  [web/README.md](../web/README.md#accessibility).
- **A second entry, the reader** (`web/src/reader/`, lot 9), is the script and stylesheet
  of published pages, built to stable names (`/reader/reader.js`, `/reader/reader.css`)
  because the API's pages name them. It has no React and loads ECharts only when a chart
  scrolls into view.

## Access

Each request resolves a role for the project (`ProjectAccessService`):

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

Only the owner manages sharing. The owner can hand the project to a member (lot 5): the
member becomes the owner, the owner an editor, and the published piece follows.

People in a project see the sources its capsules cite, without the owner's private
notes. A capsule may cite only your own sources, or ones its project already cites.

**Friends** (lot 5) are a second, separate circle: two accounts that accepted each other.
A friend sees your library's sources that are not hidden from friends (never the notes or
the documents), can copy one into their own, and reads what you publish for friends.
Friendship opens no project. A request by address never says whether the address has an
account, and matches an account only once its address is confirmed. Everything a friend
may see is checked against `friendship` on each request, so ending a friendship ends it.

## Auth

[Better Auth](https://www.better-auth.com) owns accounts, sessions, password reset,
email verification, sign-in links and social providers. It is mounted at `/api/auth/*`
before Nest's pipeline, on its own connection to the same database, and its tables are
migrated by its own migrator.

- Email verification is required only when `SMTP_URL` is set. Without email delivery,
  nobody could ever verify.
- `SIGNUP=invite-only` blocks account creation in a `user.create.before` hook unless the
  email is in `ALLOWED_EMAILS` or has a pending invitation (`HasPendingInviteQuery`).
- Deleting an account first removes the files of the projects it owns and its library's
  documents (`RemoveAccountFilesCommand`). The rows go through the database cascade.

## AI

Lot 3 brings AI in two ways, both on the person's own account, never the operator's
([ai](../api/src/ai/README.md), [mcp](../api/src/mcp/README.md)):

- **AI inside paperclip** runs on keys people add in Settings (sealed with a key derived
  from `AUTH_SECRET`), or on an Ollama the operator offers with `OLLAMA_URL`. The chat
  sends the board as an outline (`boardOutline` in `core/src/ai.ts`, cut to a budget) and
  streams the answer as Server-Sent Events. The AI can read capsules and search the
  library through tools, and suggest changes as operations, which are checked like any
  other and stored as a proposal. Applying one goes through `ApplyOpsCommand`, so the
  board, its history and live sync treat it as any edit, credited to the AI.
- **paperclip inside an AI app**: `/api/mcp` is an MCP server. Better Auth's `mcp()`
  plugin is the OAuth 2.1 server the app signs in with (dynamic registration, client
  metadata documents, consent on `/consent`); its tokens are JWTs bound to `/api/mcp`.
  The tools dispatch the same queries and commands as the chat, and an app's changes
  apply at once, credited to the app. Since lot 25 an app can also rename a project, put a
  picture on a capsule, add a table to the library and draw a chart from it; a file comes
  as a link the server fetches (a file of the conversation, for ChatGPT, is a short-lived
  link too).

An AI's actor is `{ kind: 'ai' }`, named after the model or the app. The person who
accepted, or whose token it is, stays the op's `user_id`.

## Writing

Lot 4 turns the board into the piece it becomes, without a second copy of the text:

- **The piece is assembled, not stored.** Core's `assemblePiece` reads the board in order:
  each topic but Unsorted is a section, each capsule a block with its `text`, its figure
  (chart or picture) and its citation. The editor, the exports and the AI prompts all read
  it, so they agree on the order, the words and the notes.
- **Text is Markdown, rendered from a tree.** Core's `parseMarkdown` gives paragraphs,
  emphasis, links (http, https and mailto only), quotes, lists and small headings; React,
  Word and the print view render that tree. No output takes HTML from an author.
- **Citations are per block**: the capsule's source, after the block's last words, as a
  note, an author and year, or a number, with the list of references or an annex as the
  preset says.
- **The AI only suggests.** `POST /api/projects/:id/write` runs a prompt on a block or a
  section and returns text or checks per capsule; nothing is saved until the person accepts
  a suggestion, which is an ordinary `updateCapsule`. A prompt for the whole piece runs one
  section at a time from the browser, so each request stays small and can be stopped.
- **Exports are built in the browser**: Word (the `docx` library, with real footnotes),
  Markdown (a zip with its figures) and PDF (the paged preview's pages, printed, lot 28). The
  server does not render documents; it renders published pages (lot 9) as HTML.
- **The document's styles** (lot 26): a style sheet per project, in the writing settings
  (`writing.layout`, only what differs from the preset's sheet, changed by `updateWriting`
  like the other settings). Core's `layout.ts` gives the whole sheet (`layoutOf`) and each
  style as CSS (`styleCss`); Write mode, the paged preview and published pages set it inline
  (the Content-Security-Policies allow style attributes, not style sheets made at run time),
  and the Word export turns it into Word styles, with the page, its numbers, header, footer
  and contents, and the fonts embedded. Twelve free font families are served from
  `/doc-fonts/`, fetched by a page only when a style uses them.
- **Notes and headings in the text** (lot 27): `^[…]` is a note at the foot of the page and
  `##`, `###` headings inside a section, in core's Markdown. `assemblePiece` numbers the
  author's notes and the citation notes together in reading order, swapping each note for
  its number (`ref`), so every output (Write mode, Word's real footnotes, Markdown's
  `[^n]`, the published page) shows the same numbers.
- **The paged preview** (lot 28): Paged.js cuts the piece into pages of the chosen paper in
  the browser, notes at the foot of their page; the app adds the header, footer, page
  numbers and the contents' numbers. The PDF is those pages printed. Paged.js's CSS goes
  into constructed style sheets, so the app's Content-Security-Policy stays as it was.
- **The piece's structure** (lot 36): `assemblePiece` gives each section its title in the
  piece and whether its heading is hidden (no number, no line in the contents) or it
  starts a new page; the front matter (`piece.front`); cross-references, `{fig:<capsule
  id>}` and `{sec:<topic id>}` in the text, replaced by "Figure 3" and "Section 4" from the
  piece's order before notes are numbered, so every output reads the same words; a note
  right after one to the same source as "Ibid.", a later one as a short form; and
  `piece.checks`, what the checks found (cross-references that point nowhere, figures
  referred to while unnumbered, written blocks with no link to the one before). A figure
  may be kept with its text and have the text wrapped around it (`display.keep`, `wrap`):
  a float in Write mode, the preview and published pages, a floating table in Word; since
  lot 37 the text of the blocks after it runs beside it too, outside Write mode. Lot 37 also
  gives the byline (`bylineOf`: authors with the numbers of their affiliations) and the front
  matter's text types (subtitle, authors, affiliation, abstract). An
  open preview makes its pages again when the board changes, drawing only the figures
  that changed.
- **The piece has its own language** (lot 6), apart from the interface's: the published
  page's `lang` and its own words ("Notes", "References", the dates; core's `pieceTerms`,
  English or French), the exports' headings, the numbers and dates of new charts, and the
  language the AI is asked to write in. A new project takes the interface's language, and
  a French one starts with its preset's topics in French (`presetTopics`).

## Charts

Lot 8 puts charts on capsules, drawn in the browser from a dataset the capsule cites:

- **A dataset is a library source** whose document is CSV, TSV or JSON. The board holds
  only the chart's settings (`capsule.chart`, checked by `cleanChart` wherever it enters),
  so a chart syncs, works with the board's history, and travels in an export with the
  source it cites. People in the project read the data through the cited source, as they
  open any cited document.
- **The pipeline is core's, and deterministic**: `readData` turns the bytes into a typed
  table with the chart's read settings (guesses, overridden where the person said so),
  `runSteps` shapes it (each step skipped and reported if its column is gone), and
  `drawChart` builds an ECharts option, or a table, a big number, or the problems that stop
  the chart. Numbers and dates are written per the chart's language by core, never by the
  machine's locale.
- **ECharts is loaded on demand** in the web app, with the SVG renderer. Lot 4's exports
  draw it in the browser, in the light theme, and so do published pieces' still pictures
  (lot 9); a published page's reader draws the interactive chart with the same `drawChart`.
  The server never runs ECharts.
- **AI chart help** goes through `POST /api/ai/chart` on the person's AI: the browser
  sends `summarizeTable` (columns, ranges, a few rows), never the file, and fits each
  answer to the real table before showing it.

## Publishing

Lot 9 publishes a project's piece at `<APP_URL>/a/<id>-<slug>`, readable by anyone with
the link, or public, unless the operator sets `PUBLISHING=off` (off by default until
lot 7 gave the operator reports and removal). Lot 5 added a third audience,
**friends**, which needs no setting: the page answers only the author's friends and the
project's members, signed in (401 with a sign-in page otherwise, 404 to anyone else
signed in), names the author,
and is listed on their friends' Friends page.

- **A snapshot, assembled by the server.** Publishing runs core's `assemblePiece` on the
  board and stores the result (core's `Snapshot`) on the `publication` row. Nothing on the
  page reads the board again; the owner publishes again to update it, at the same address.
- **The browser sends only what it alone can make**: each chart's table after its steps and
  a still picture (PNG, light theme), with the board version it drew them from; the server
  publishes only from that version, so text and charts come from the same board. The server keeps only the columns the chart draws
  (`chartColumns`), whatever the browser sent, so the rest of a dataset never goes public.
  Uploaded pictures are copied into the publication's folder; pictures on other sites
  become links, so a reader's browser calls no other site.
- **The page is HTML rendered on each visit** from the snapshot (`api/src/publishing/page-html.ts`),
  escaped throughout and readable without scripts. Each chart is its still picture plus its
  data in a JSON island; the reader script swaps in the interactive chart, in the reader's
  light or dark theme.
- **In the piece's language** (lot 6): the snapshot keeps it (`lang`), and the page, the
  friends' sign-in page and an untitled chart's label follow it, not the reader's settings.
  Snapshots from before lot 6 read as English.
- **Its own headers**: a strict Content-Security-Policy, `noindex` unless the audience is
  public, `no-cache` so unpublishing takes effect at once (`private` too for friends). Unpublished pages and deleted
  projects answer 410. A version's files stay one publish longer, so a reader who opened
  the page just before still gets its pictures.
- **Reports and removal** (lot 7): every page links to a report form. The operator removes
  a page from the admin page (`publication.removed_at`): it answers 410 saying so, its
  pictures 404, it leaves friends' lists, and its owner cannot publish it again until the
  operator restores it. The snapshot stays, so restoring brings the same page back.

## A public server (lot 7)

What a server open to strangers needs, each piece in the module that owns it:

- **Storage quota** ([quota](../api/src/quota/README.md)): counted from what an account
  owns (images, documents, boards with their history, published pieces), checked before
  anything new is stored. No running total: a few `sum()` queries. Lot 12 added text,
  deleted projects and a refusal of edits well over it (below).
- **Who gets in** ([auth](../api/src/auth/README.md)): `MAX_USERS`, tighter Better Auth
  rate limits on sign-up and emails, and per-address mail limits (3 an hour per visitor
  asking, 20 in all), so the server cannot be used to flood someone's inbox or keep them
  from their own sign-in link.
- **Moderation** ([moderation](../api/src/moderation/README.md)): reports, removal,
  suspension (no session, no MCP token, pages removed), and the admin page, for the
  addresses in `ADMIN_EMAILS`.
- **Terms**: only when the operator names themselves (`OPERATOR_NAME`) or gives their own
  pages (`TERMS_URL`), so a private install asks nothing. The built-in texts are in the
  web app (`web/src/legal/`); acceptance is a row per version (`terms_acceptance`), and the
  web app's `TermsGate` asks again when the version changes. Since lot 12 the API enforces
  them too: a global guard answers 403 `TERMS_NOT_ACCEPTED` on every route not marked
  `@WithoutTerms()`, and the MCP route checks the same.
- **Abuse limits** (lot 12): everything an account writes counts in its quota (text
  included, deleted projects until the purge), changes are refused past 110% of it, and an
  hourly write budget per account bounds how fast it gets there
  ([quota](../api/src/quota/README.md)). The quota is checked inside the transaction that
  stores, so stores at the same moment cannot both pass.
- **Operations**, outside the API process: `npm run backup` (SQLite's online backup and the
  files, unchanged files hard-linked to the previous backup), `npm run restore`, and
  `npm run purge` (deleted projects after `PURGE_AFTER_DAYS`, orphan folders). The
  operator runs them from cron; [docs/deploy.md](deploy.md) says how.
- **Monitoring**: `GET /api/health/ready` (database and disk), quiet start-up logs, JSON
  lines with `LOG_FORMAT=json`, and a busy database answered 503 `DATABASE_BUSY`, which
  the web app retries.

## Security

- **Same-origin writes**: every mutating `/api` request with an `Origin` header other than
  `APP_URL` gets a 403. On top of that, Better Auth's session cookies default to
  `SameSite=Lax`.
- **Fetching a link** (lot 25, the connector's pictures and tables): https only, to public
  addresses only, checked on the address connected to (a name that resolves to a private
  one, or a redirect to one, is refused), size and time limits kept while reading, 60
  links an hour per account (`PublicFetch` in `api/src/common/fetch/`).
- **Uploads**: only PNG, JPEG, GIF, WebP and AVIF images, checked by content type, and
  served with `nosniff`. SVG is refused because it can carry scripts. Uploads over their
  limit are refused from `Content-Length`, before the body is read.
- **Headers**: `X-Content-Type-Options: nosniff`, `Referrer-Policy` and
  `X-Frame-Options: DENY` on every API response, and on the app's files in the `web`
  container. Since lot 7 the app has a Content-Security-Policy, set by nginx: scripts,
  styles, fonts, workers and connections from the site only, pictures from the site and
  `https:`, no framing. Published pages (lot 9) have a stricter one: scripts, styles and pictures from the site only, no inline script, no
  framing, no forms (style attributes are allowed for the charts' tooltips).
- **Rate limits**: Better Auth limits sign-in attempts per client address, and since
  lot 7 sign-ups and the emails it sends to any one address (3 an hour per visitor, 20 in
  all).
  Invitations are limited to 40 per hour per user, reports to 5 an hour per address, all
  in memory. The client address is the socket address, or `X-Forwarded-For` when
  `TRUST_PROXY=true`. In Docker, nginx takes the visitor's address from the HTTPS proxy
  named in `REAL_IP_FROM`.
- **Secrets**: `AUTH_SECRET`, or a random secret generated once into `DATA_DIR/secret`
  with mode 0600. AI keys are sealed with AES-256-GCM under a key derived from it, bound
  to their row, and never sent back.
- **Outbound requests**: the API calls AI providers only at their own addresses (or the
  operator's `*_BASE_URL`), and Ollama only at `OLLAMA_URL`. A client metadata document
  for an AI app is fetched only from a public address.
- **AI apps**: their servers call `/api/mcp` and the OAuth token route with a bearer token
  or a code, never a cookie, and send no `Origin`, so the same-origin rule lets them
  through. A request from another site's page is still refused: browser-based MCP clients
  would need CORS (a follow-up).

## Running and deploying

- **Development** (`npm run dev`): `tsc --watch` rebuilds `core` and the API, Node
  restarts the API when its build changes, and Vite serves the app on 5173 and passes
  `/api` to the API on 8787. The browser sees one origin.
- **Docker** (`docker compose up`): two images built from the one repository.
  `api/Dockerfile` builds `core` and the API, and starts by migrating. `web/Dockerfile`
  builds the app and serves it with nginx
  ([web/nginx.conf.template](../web/nginx.conf.template)), which forwards `/api` to the
  API with buffering off for the live events and the chat, forwards `/.well-known` for
  the MCP connector's discovery and `/a/` for published pieces, and serves the reader's
  files under `/reader/` unhashed and checked on every visit. Only `web` is published. Data lives in the
  `paperclip-data` volume.
- **A public server**: [docs/deploy.md](deploy.md) covers the HTTPS proxy, the settings,
  cron for backups and the purge, uptime checks, upgrades and restores.

## Limits of this design

These are deliberate. Each lifts when the need is real.

- **One API process.** Live events go through an in-memory emitter
  (`LiveEventsService`), and presence, the rate limits (invitations, reports, sign-up and
  emails), the one-answer-at-a-time AI lock and the one-publish-at-a-time lock are in
  memory too. Running two
  instances needs a shared bus (Redis or Postgres `LISTEN`/`NOTIFY`) and a shared limiter.
- **SQLite.** In WAL mode it takes far more traffic than a writing tool sees. Postgres
  becomes worth it with several instances or managed backups. Lot 7's `npm run backup`
  covers one server.
- **Whole-board documents.** Fine up to the 5 MB cap. Larger projects would need the board
  split by topic.
- **Purge from cron.** Deleted projects stay for `PURGE_AFTER_DAYS`, until the operator's
  `npm run purge` removes them: the API never deletes on a timer itself.
