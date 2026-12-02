# paperclip

A research board for writing. Collect your material as small cards called *capsules*:
an event, a quote, a picture, a study, a figure, an idea. Sort them into the topics of
your piece, and move each one from *new* to *written*. Everything is saved online and
syncs live across your devices and the people you share with. It installs as an app on
phones and computers, and keeps working offline.

paperclip runs as a single process with a single SQLite file. You can use the hosted
version or run your own.

> Status: **lot 1 (foundation)**. What is built, what is verified and what comes next
> are in [STATUS.md](STATUS.md). The feature roadmap is in [docs/brainstorm.md](docs/brainstorm.md).

## What it does today

- **Accounts**: email and password, sign-in links by email, optional GitHub and Google
  sign-in, password reset, account export and deletion.
- **Projects**: start blank, from the *article* template, or by importing a board file.
- **Board**: topics with capsules, drag and drop (mouse and touch), search, filters by
  status, kind and "to check", a trash with restore, and the history of each capsule.
- **Live sync**: edits appear on every open device within a second. Offline edits are
  kept and sent when the connection comes back.
- **Sharing**: invite people by email as editors or viewers, or turn on a link. Anyone
  with a view link can read without an account, and an edit link lets signed-in people
  edit. Turning a link off removes everyone who joined through it.
- **Install**: a Progressive Web App. Use "Install" in the browser, or "Add to Home
  Screen" on iPhone and iPad.
- **Export**: any project downloads as JSON and imports back.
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

paperclip listens on port 8787 and keeps everything in the `paperclip-data` volume.
Put it behind a reverse proxy that serves HTTPS (Caddy, nginx, Traefik) and set
`TRUST_PROXY=true`.

### Without Docker

```sh
npm ci
npm run build             # builds the web app into dist/web
NODE_ENV=production APP_URL=https://paperclip.example.com npm start
```

`npm start` runs the database migrations, then starts the server. The server refuses to
start on a database that was never migrated.

### Backups

Everything lives in `DATA_DIR`: the database `paperclip.db`, the `uploads/` folder and the
generated `secret`. To back up a live server, copy the database with SQLite's own backup,
`sqlite3 data/paperclip.db ".backup backup.db"`, and copy `uploads/` alongside it.

## Configuration

Every setting is optional. See [.env.example](.env.example) for details.

| Variable | Default | What it does |
|---|---|---|
| `APP_URL` | `http://localhost:5173` in dev, `http://localhost:8787` in production | The address people open. Email links point here, and only this origin may make changes. |
| `PORT` / `HOST` | `8787` / `localhost` in dev, `0.0.0.0` in production | Where the server listens. |
| `DATA_DIR` | `./data` | Database, uploads and generated secret. |
| `AUTH_SECRET` | generated into `DATA_DIR/secret` | Signs sessions. Set it explicitly on a server. |
| `SMTP_URL`, `MAIL_FROM` | none: emails go to the terminal | Email delivery. When set, new password accounts must confirm their email. |
| `SIGNUP` | `open` | `invite-only` lets only invited addresses and `ALLOWED_EMAILS` sign up. |
| `ALLOWED_EMAILS` | none | Comma-separated addresses, or `@domain` for a whole domain. |
| `GITHUB_CLIENT_ID` / `_SECRET` | none | GitHub sign-in. Callback: `<APP_URL>/api/auth/callback/github`. |
| `GOOGLE_CLIENT_ID` / `_SECRET` | none | Google sign-in. Callback: `<APP_URL>/api/auth/callback/google`. |
| `MAX_UPLOAD_MB` | `10` | Largest image upload. |
| `TRUST_PROXY` | `false` | Read the visitor's address from `X-Forwarded-For` (only behind a proxy). |
| `WEB_DIR` | `dist/web` | Where the built web app is served from in production. |

## Importing an old board

paperclip reads the `board.json` of the original local research board, and its own
exports. On the projects page, choose **Import**, then select the `board.json` together
with the images it refers to. Images whose file names match are uploaded and attached
to their capsules.

## Scripts

| Command | What it does |
|---|---|
| `npm run dev` | Migrates, then runs the API (port 8787, restarts on change) and the web app (port 5173, hot reload). |
| `npm run build` | Builds the web app into `dist/web`. |
| `npm start` | Migrates, then serves the API and the built web app on one port. |
| `npm run db:migrate` | Runs the database migrations. Safe to run again. |
| `npm test` | Runs the tests (Vitest). |
| `npm run typecheck` | Type-checks everything. |
| `npm run check` | Type-check, tests and build: run it before every commit. |
| `npm run icons` | Regenerates the app icons from `src/web/public/logo.svg`. |

## How it is built

- **Server**: [Hono](https://hono.dev) on Node, run directly from TypeScript with no build
  step. [Better Auth](https://www.better-auth.com) handles accounts and
  [better-sqlite3](https://github.com/WiseLibs/better-sqlite3) the storage.
- **Web**: React, React Router and Vite, installable through `vite-plugin-pwa`.
- **Shared**: the board model and its operations (`src/shared`) run on both sides. The
  server holds the truth, and every change is an operation in a log that clients replay.

```
src/
  shared/   board model, operations, importer (server and browser)
  server/   config, database, migrations, auth, store, HTTP API, live events
  web/      pages, board, components, sync client, styles
tests/      operations, importer, HTTP API
docs/       architecture, brainstorm
```

Design tokens (colours, spacing, type) all live in `src/web/styles/tokens.css`, so the
look can change without touching components. More in [docs/architecture.md](docs/architecture.md).

## Not verified yet

These paths are written but have not been tried end to end:

- Sending real email through `SMTP_URL`.
- GitHub and Google sign-in.
- Installing the app and dragging cards on a real phone. The phone layout was checked in a
  narrow desktop browser frame.
- Accepting an invitation through the web pages. The API tests cover it.
- The Docker image on its default `node:24` base, and `docker compose up`. The image was
  tested on a `node:22` base. Details are in [STATUS.md](STATUS.md).

## Licence

paperclip is free software, licensed under the
[GNU Affero General Public License, version 3 or later](LICENSE). You may use, change
and host it, including for others. If you run a modified version as an online service,
you must offer its source code to the people who use it.
