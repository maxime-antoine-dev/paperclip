# paperclip

A research board for writing: one Node process, one SQLite file, a React PWA.
Start with README.md (how to run), docs/architecture.md (how it works), STATUS.md
(what is done and what was deliberately left out).

## Commands

- `npm run dev`: migrate, then API on 8787 and web on 5173. Emails print in the terminal.
- `npm run check`: type-check, tests, build. Run it before every commit and show its output.
- `npm run db:migrate`: idempotent. The server never migrates on boot.

## Rules

- The server runs `.ts` through Node type stripping with no build: erasable syntax only
  (no enums, no parameter properties), and relative imports keep the `.ts` extension.
- `applyOp` in `src/shared/ops.ts` must stay deterministic: no `Date.now()`, no
  randomness, no locale-dependent sorting. Clients and server replay the same log.
- Every change to a board is an `Op`. Never write `project.state` outside `store.applyOps`.
- SQL lives in `src/server/store.ts`. Migrations are append-only, numbered entries in
  `src/server/migrations.ts`, and a shipped one is never edited.
- Colours, spacing and type are tokens in `src/web/styles/tokens.css`. No raw colours in
  components or other stylesheets, so a design pass can swap the tokens.
- Work ships in lots (see STATUS.md). Scope that shows up mid-lot goes on the follow-up
  list with a reason, not into the diff.
- If behaviour changes, update README.md or docs/architecture.md in the same change.
- Conventional commits, lowercase, imperative, naming what a user would notice.
