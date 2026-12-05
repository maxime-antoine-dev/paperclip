# paperclip

A research board for writing. Collect your material as small cards called *capsules*:
an event, a quote, a picture, a study, a figure, an idea. Sort them into the topics of
your piece, and move each one from *new* to *written*. Everything is saved online and
syncs live across your devices and the people you share with. It installs as an app on
phones and computers, and keeps working offline.

paperclip is an API and a web app, with a single SQLite file. You can use the hosted
version or run your own.

> Status: **lot 1 (foundation)**, **lot 2 (sources)**, **lot 3 (AI)**, **lot 8 (charts)**,
> **lot 4 (writing)**, **lot 9 (publishing)**, **lot 5 (together)** and **lot 6 (comfort)** are done, and **lot 10** moved paperclip to an API and a web app. What is built, what is verified and what comes next
> are in [STATUS.md](STATUS.md). The feature roadmap is in [docs/brainstorm.md](docs/brainstorm.md).

## What it does today

- **Accounts**: email and password, sign-in links by email, optional GitHub and Google
  sign-in, password reset, account export and deletion.
- **Projects**: start from a preset (blank, article or essay, investigation, thesis chapter,
  podcast episode, grant proposal), which sets the topics, the citation style and how
  the piece exports, or by importing a board file.
- **Board**: topics with capsules, drag and drop (mouse and touch), search, filters by
  status, kind, tag and "to check", a trash with restore, and the history of each capsule.
  Capsules take tags and a date (a year, a month or a day).
- **Views and undo**: see the same board as a list by topic, a table sorted by any column,
  or a timeline of its dated capsules. Undo and redo your changes to a board with the
  toolbar or Ctrl or ⌘+Z.
- **Search every project**: words or `#tags`, across all the projects you are in; a result
  opens its capsule.
- **Live sync**: edits appear on every open device within a second. Offline edits are
  kept and sent when the connection comes back.
- **Sharing**: invite people by email as editors or viewers, or turn on a link. Anyone
  with a view link can read without an account, and an edit link lets signed-in people
  edit. Turning a link off removes everyone who joined through it. The owner can hand the
  project to a member, and stays on as an editor.
- **Working together**: see who else has the board open, and the capsule each one is on.
  Comment on a capsule, with a count on its card that updates live; edit your comments,
  resolve them, reopen them. **Activity** tells who added, changed, commented, joined and
  published, and when.
- **Friends**: ask someone by address, or among the people you share a project with. Friends
  see each other's sources (except the ones marked **Hide from friends**, and never notes or
  documents), add them to their own library in one click, and read the pieces published for
  friends, listed on the Friends page.
- **Source library**: one per account, across projects. A source has its citation
  (authors, year, where it was published, DOI, ISBN, link, pages), tags, a private note,
  a "to check" note and at most one document (PDF, image, Word, text, table, EPUB, audio).
  The library is a table of your sources, each with its kind, guessed from the DOI, ISBN,
  link or file, with search and filters by kind, year, project, tag and "to check". A capsule cites a source with a
  locator, such as a page; people in the project see the citation and can open the
  document, never your notes.
- **Search inside your documents**: the text of PDFs, Word and OpenDocument files, EPUB
  books and text files is read when you store them; the library's search finds words in
  them, with the page, and AI apps read a source page by page to check a quote or a figure
  before writing it.
- **Bring material in fast**: drop files or links on the board or on a topic (or use
  **Add documents**): each becomes a source and a capsule citing it. A source you already
  have, by DOI, ISBN, link or identical file, is reused.
- **Import from past AI conversations**: copy a prompt into an old ChatGPT or Claude
  conversation, paste its answer back, and check everything in a preview before it lands
  in your library, a project or a new project. The format is published in
  [docs/import-format.md](docs/import-format.md).
- **Use your boards from Claude or ChatGPT**, the main way to work with AI here: add
  paperclip as a connector (MCP) with the address shown in Settings, which says how for
  each app. The app signs in to your account, asks your consent, and can then read your
  boards, search your library, add sources, create and rename projects, change boards, put
  a picture on a capsule, add a table of data and draw a chart from it (from a file you
  give it in the conversation, or a link), and set the layout, credited by name. Each
  answer links back to the project or capsule in paperclip, and says what a change leaves
  to put right (a capsule marked written with no text, a quote with no source...). The
  board shows the app while it works, and the project's activity undoes what it changed,
  keeping what you changed since. Leave it requests on capsules (**Ask an AI…**: "find a
  source for this", "write it up"), then ask it to do your paperclip requests: it answers
  each in the capsule's comments. It reads and writes comments too, marked as the app's.
  It knows the piece's settings (preset, language, citations, style, length), reads the
  piece as a text, runs your own writing prompts (and the built-in ones) on a block, a
  section or the whole piece, and searches across your projects. Settings lists the connected apps and disconnects them.
  Needs the server on HTTPS.
- **AI inside paperclip, on your own key** (optional): connect Claude, ChatGPT (an OpenAI
  key), OpenRouter, or the server's Ollama in Settings. **Ask your AI** on a board opens a
  chat that reads the board and your library; the changes it suggests (new capsules,
  moves, statuses) show as a list you apply or reject, credited to the AI in each
  capsule's history. **Fill in with AI** turns a pasted reference into citation fields, and
  **Fix with AI** tidies a source's; you pick the fields to keep. Keys are sealed on the
  server and never shown again. Without a connection, these buttons do not show.
- **Charts from your data**: on a capsule, **Make a chart** from a CSV, TSV or JSON file,
  or a table pasted from a spreadsheet; the file joins your library and the capsule cites
  it. paperclip shows how it read the file (separator, decimal comma, dates, header) and
  lets you correct it, then shape the table in steps (filter, sort, group, wide to long, a
  computed column) without ever changing the file. Pick a kind (lines, areas, bars,
  scatter, pie, histogram, heatmap, table, big number, and a chronology of events and
  periods in lanes, a treemap, a radar, a box plot, flows and a waterfall; each says what it
  is good for, or why your columns do not allow it), the columns for each role, titles, number
  format by language, colours (with warnings for colours too close) and a highlight. The
  chart is interactive in the capsule, a small picture on the card, and downloads as PNG,
  SVG or CSV. Your AI can suggest charts or change one as you ask; it sees a summary of
  the data, never the file.
- **Write the piece beside the board**: **Write** shows the board as the text it becomes,
  each topic a section and each capsule a block you write in, with its chart or picture
  and its source cited as a note, an author and year, or a number. Move blocks by
  dragging, split one at the cursor, follow the word count against a target. Your AI
  drafts a block, a section or the whole piece, writes an introduction or a conclusion,
  shortens, changes the tone or finds claims without a source, always as suggestions you
  accept or reject. Write your own prompts with variables and share them with a project.
  Export to Word (with real footnotes), PDF or Markdown, laid out as the preset says: an
  annex of sources for an investigation, a script with timings and show notes for a
  podcast.
- **Shape the piece**: a subtitle, the authors and co-authors with their affiliations, and
  an abstract under the title, each styled on its own; a section's
  own title in the piece, a hidden heading, a new page; sections moved anywhere; "see
  {fig:…}" and "{sec:…}" references that read "Figure 3" and "Section 4" in the real order;
  a caption per figure; "Ibid." and short forms in the notes; a figure on a side with the
  text around it, or kept with its text; a connector per block and checks that point out
  broken references and blocks with no link to the one before; a preview that follows
  changes made by AI apps or others.
- **Publish the piece online**: the owner publishes it at an address that never changes,
  for their friends, signed in (always), or, unless the server turns it off
  (`PUBLISHING=off`), for anyone with the link or listed by search engines. Readers get a page made for reading, light or dark, with its notes and
  references, and charts that become interactive as they scroll by. Only what each chart
  draws is published, never the rest of the data. It is a copy: publish again to update
  it, or unpublish and the address says the piece is gone.
- **Install**: a Progressive Web App. Use "Install" in the browser, or "Add to Home
  Screen" on iPhone and iPad.
- **Export**: any project downloads as JSON, with the sources it cites, and imports back.
  The library exports whole or in part, and your account export includes it.
- **Layout like a word processor**: each project styles its title, headings, body, quotes,
  lists, captions, notes, references, header and footer (font among twelve, size, bold,
  italic, underline, colour, capitals, alignment, spacing), and sets its page (A4 or
  Letter, margins, a title page, page numbers from the page chosen, header and footer, a
  table of contents, each section from a new page), a first-line indent for paragraphs, and
  how figures sit (their width, side, captions above or below, "Figure 1." numbering, a
  border); one picture or chart can take its own width and side, and any block can start a
  new page. Write mode, the paged preview, Word (fonts embedded) and the published page
  follow it, and AI apps can read and change it.
- **Notes and headings**: `^[a note]` in the text makes a numbered note at the foot of the
  page (a **Note** button writes it), numbered with the citations; `##` and `###` make
  headings inside a section, which the table of contents lists.
- **A paged preview**: the piece as real pages (the paper, page numbers, header, footer,
  title page, contents with its page numbers, notes at the foot of their page); the PDF is
  those pages printed.
- **English or French**: the interface opens in English; French is a choice in Settings.
- **Keyboard and screen readers**: every control has a name, Alt or Option with the arrow
  keys moves a capsule, focus comes back where it was when a panel or dialog closes, and
  saving, errors and moves are announced.
- **Open it to others**: a storage quota per account, a cap on accounts, limits on
  sign-up and sign-in emails, a "Report this page" link on every published page, and an
  admin page where the operator removes or restores pages and suspends accounts. Terms of
  use and a privacy policy (built in, or the operator's own) that people accept, backups
  that link unchanged files, and a purge of deleted projects. See
  [docs/deploy.md](docs/deploy.md).
  Each piece has its own language (English, French, German, Spanish, Italian, Dutch or
  Portuguese), used by its published page, its exports, new charts and the AI.
- Light and dark themes, responsive down to phone width.

## Run it on your machine

You need **Node.js 22.18 or newer** (`node --version`).

```sh
git clone https://github.com/maxime-antoine-dev/paperclip.git
cd paperclip
npm install
npm run dev
```

Open <http://localhost:5173> and create an account. Your data is kept in `./data`.
The API runs on port 8787, and describes itself at <http://localhost:8787/api/docs>.

Without email settings, paperclip **prints emails in the terminal** instead of sending
them: sign-in links, password resets and invitations show up as `[mail] ...` lines.
When you invite someone, the share dialog also shows the invitation link so you can send
it yourself.

## Run it on a server

### With Docker

```sh
cp .env.example .env      # then set APP_URL, AUTH_SECRET and, ideally, SMTP_URL
docker compose up -d
```

This runs two containers. `web` serves the app with nginx and forwards `/api` to `api`,
the API, which keeps everything in the `paperclip-data` volume. Only `web` is published,
on port 8787 (or `PORT`) of this machine only (`BIND_ADDRESS`, `127.0.0.1` by default). The
API runs its migrations each time it starts. `scripts/deploy.sh` upgrades a server from
`main`, and `.github/workflows/deploy.yml` runs it on each push (docs/deploy.md).

Put it behind a reverse proxy that serves HTTPS (Caddy, nginx, Traefik), and set
`REAL_IP_FROM` to your proxy's address as the `web` container sees it, so rate limits and
reports count per visitor rather than per proxy. To accept documents larger than 30 MB,
raise `MAX_DOCUMENT_MB` in `.env` and `MAX_BODY_SIZE` on the `web` service together.

Opening a server to people you do not know (an operator, terms, admin, backups, uptime
checks, upgrades) is described step by step in [docs/deploy.md](docs/deploy.md).

### Without Docker

```sh
npm ci
npm run build             # builds core, the API into api/dist and the app into web/dist
NODE_ENV=production APP_URL=https://paperclip.example.com npm start
```

`npm start` runs the database migrations, then starts the API. The API refuses to start
on a database that is not up to date. The API does not serve the app: serve `web/dist`
with any web server that answers unknown paths with `index.html` and forwards `/api` to
the API. [web/nginx.conf.template](web/nginx.conf.template) is a working nginx setup.

### Backups

Everything lives in `DATA_DIR`: the database `paperclip.db`, the `uploads/`, `sources/` and
`published/` folders, and the generated `secret`. `npm run backup` copies all of it while
the server runs, into `DATA_DIR/backups/paperclip-<time>/` (or `BACKUP_DIR`), linking the
files that did not change since the previous backup, and keeps the last 7 (`BACKUP_KEEP`).
`npm run restore -- <folder> --replace`, with the API stopped, puts one back and moves the
current data aside. With Docker, `docker compose exec api npm run backup`. Copy the backups
off the machine too: [docs/deploy.md](docs/deploy.md) shows how.

## Configuration

Every setting is optional. See [.env.example](.env.example) for details.

| Variable | Default | What it does |
|---|---|---|
| `APP_URL` | `http://localhost:5173` in dev, `http://localhost:8787` in production | The address people open. Email links point here, and only this origin may make changes. |
| `PORT` / `HOST` | `8787` / `localhost` in dev, `0.0.0.0` in production | Where the API listens. |
| `DATA_DIR` | `./data` | Database, uploads and generated secret. |
| `AUTH_SECRET` | generated into `DATA_DIR/secret` | Signs sessions. Set it explicitly on a server. |
| `SMTP_URL`, `MAIL_FROM` | none: emails go to the terminal | Email delivery. When set, new password accounts must confirm their email. |
| `SIGNUP` | `open` | `invite-only` lets only invited addresses and `ALLOWED_EMAILS` sign up. |
| `ALLOWED_EMAILS` | none | Comma-separated addresses, or `@domain` for a whole domain. |
| `GITHUB_CLIENT_ID` / `_SECRET` | none | GitHub sign-in. Callback: `<APP_URL>/api/auth/callback/github`. |
| `GOOGLE_CLIENT_ID` / `_SECRET` | none | Google sign-in. Callback: `<APP_URL>/api/auth/callback/google`. |
| `MAX_UPLOAD_MB` | `10` | Largest image upload. |
| `MAX_DOCUMENT_MB` | `30` | Largest document in the source library. |
| `OLLAMA_URL` | none | An Ollama server everyone on this paperclip may use (e.g. `http://localhost:11434`). Without it, Ollama is not offered. |
| `ANTHROPIC_BASE_URL`, `OPENAI_BASE_URL`, `OPENROUTER_BASE_URL` | the providers' own | Send those providers' requests through a proxy or gateway. |
| `MCP` | on | `off` turns off the MCP connector. It is on only when `APP_URL` is HTTPS (or `localhost`). |
| `PUBLISHING` | on | `off` stops project owners publishing their piece at a public address (`<APP_URL>/a/...`), for anyone with the link or publicly. Publishing for friends, who must sign in to read, works either way. |
| `TRUST_PROXY` | `false` | Read the visitor's address from `X-Forwarded-For` (only behind a proxy). Docker Compose sets it, since the API sits behind the `web` container. |
| `BIND_ADDRESS` | `127.0.0.1` | Docker only: where the `web` container is published. `0.0.0.0` for an HTTPS proxy on another machine. |
| `REAL_IP_FROM` | `127.0.0.1/32` | Docker only, on the `web` service: the address of your HTTPS proxy, whose `X-Forwarded-For` nginx trusts. |
| `QUOTA_MB` | `1000` | Storage per account, in MB: images, the source library, boards with their history, comments and AI chats, and published pieces; deleted projects until they are purged. Past 110% of it, changes are refused too. `0` for no limit. |
| `WRITE_MB_PER_HOUR` | `20` | What one account may write in an hour, in MB: board changes, comments, AI chat questions and source entries (lot 12). Past it the API answers 429 and the app tries again later. `0` for no limit. |
| `MAX_USERS` | none | Stop sign-ups once the server has this many accounts. Invited people still get in. |
| `ADMIN_EMAILS` | none | Comma-separated addresses that see the admin page and get reports by email, once confirmed (without SMTP, by signing in once with a sign-in link from the log). |
| `OPERATOR_NAME`, `OPERATOR_EMAIL` | none | Who runs the server, for the terms and privacy policy. Setting `OPERATOR_NAME` turns on the built-in terms, which everyone accepts before going on. |
| `TERMS_URL`, `PRIVACY_URL`, `TERMS_VERSION` | none | Your own terms and privacy pages instead of the built-in ones; raise `TERMS_VERSION` when they change, so everyone accepts them again. |
| `SOURCE_URL` | this repository | Where the landing page says the source code is (the AGPL asks you to offer yours if you change it). |
| `LOG_FORMAT` | text | `json` writes one JSON object per log line, for a log collector. |
| `BACKUP_DIR`, `BACKUP_KEEP` | `DATA_DIR/backups`, `7` | Where `npm run backup` writes, and how many backups it keeps. |
| `PURGE_AFTER_DAYS` | `30` | How long a deleted project waits before `npm run purge` removes it for good. |

## Importing an old board

paperclip reads the `board.json` of the original local research board, and its own
exports. On the projects page, choose **Import**, then select the `board.json` together
with the images it refers to. Images whose file names match are uploaded and attached
to their capsules.

## Scripts

| Command | What it does |
|---|---|
| `npm run dev` | Builds, migrates, then runs the API (port 8787, rebuilt and restarted on change) and the web app (port 5173, hot reload). |
| `npm run build` | Builds `core`, the API into `api/dist` and the web app into `web/dist`. |
| `npm start` | Migrates, then starts the built API. |
| `npm run db:migrate` | Runs the database migrations. Safe to run again. |
| `npm run backup` | Backs up the database and files while the server runs (from `api/dist`, so build first). |
| `npm run restore -- <folder> [--replace]` | Puts a backup back, with the API stopped. `--replace` moves the current data aside first. |
| `npm run purge` | Removes for good the projects deleted more than `PURGE_AFTER_DAYS` ago, and files no row points to. |
| `npm test` | Runs the tests of `core` and the API (Vitest). |
| `npm run typecheck` | Type-checks the three workspaces. |
| `npm run lint` | Lints the API (ESLint), including the rule that controllers only dispatch. |
| `npm run openapi:export` | Writes `api/openapi.json` from the API, and the web app's types from it. |
| `npm run check` | Type-check, lint, tests, build, and a check that the OpenAPI file and the web app's types are current: run it before every commit. |
| `npm run icons` | Regenerates the app icons from `web/src/public/logo.svg`. |

## How it is built

One repository with three npm workspaces:

- **`api/`**: [NestJS](https://nestjs.com) with commands and queries
  ([CQRS](https://docs.nestjs.com/recipes/cqrs)), [TypeORM](https://typeorm.io) on SQLite
  through better-sqlite3, and [Better Auth](https://www.better-auth.com) for accounts.
  Every route is described in OpenAPI ([api/openapi.json](api/openapi.json)); the errors a
  client acts on are listed in [docs/API.md](docs/API.md).
- **`web/`**: React, React Router and Vite, installable through `vite-plugin-pwa`. It calls
  the API through a client typed from the OpenAPI file, with TanStack Query outside the
  board. Charts are drawn with [Apache ECharts](https://echarts.apache.org), loaded only
  when a chart is shown.
- **`core/`**: the board model, its operations, the source library rules, and reading
  data and drawing charts, with no I/O. They run in the API and in the browser. The API holds the truth, and every change to a
  board is an operation in a log that clients replay.

```
api/    the API: one folder per module (projects, board, sharing, sources, ...)
web/    the web app: pages, board, components, sync client, styles
core/   board model, operations, importer, sources, data and charts (API and browser)
docs/   architecture, API errors, brainstorm
```

Design tokens (colours, spacing, type, radii, sizes) all live in
`web/src/styles/tokens.css`, light and dark, so the look can change without touching
components; a test fails on a raw colour anywhere else. The interface is set in Instrument
Sans and the piece in Newsreader, both served with the app (SIL Open Font License,
`web/src/public/fonts/OFL.txt`). More in [docs/architecture.md](docs/architecture.md).

## Not verified yet

These paths are written but have not been tried end to end:

- Sending real email through `SMTP_URL`.
- GitHub and Google sign-in.
- Installing the app and dragging cards on a real phone. The phone layout was checked in a
  narrow desktop browser frame.
- Dragging files from the desktop or links from another browser onto a board (the drop
  itself was tested with simulated drags), and pasting the import prompts into a real
  ChatGPT or Claude conversation.
- Chatting with Claude, ChatGPT or OpenRouter on a real key (the tests use fake providers;
  a real Ollama model was used in the browser), and connecting paperclip from Claude's or
  ChatGPT's own connector settings (the tests run the same OAuth and MCP exchange).
- Link previews of a published piece in real chat apps and social networks (the meta tags
  were checked, not the previews), and the published page's `/a/` and `/reader/` routes
  in the `web` container (checked with Vite's equivalent in development).
- Running behind a separate HTTPS reverse proxy. `docker compose up` itself was run and
  used in a browser. Details are in [STATUS.md](STATUS.md).

## Licence

paperclip is free software, licensed under the
[GNU Affero General Public License, version 3 or later](LICENSE). You may use, change
and host it, including for others. If you run a modified version as an online service,
you must offer its source code to the people who use it.
