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

Lot 10 (STATUS.md) turns this into a NestJS API on CQRS and a separate web app, and
replaces the layout and several rules above. Until it merges, they hold as written.

## Working on a lot

1. Read the lot's row in STATUS.md (its scope and its place in the order), then in
   docs/brainstorm.md: the lot's section, "How the lots depend on each other", and the
   Decided entries that name the lot. Ideas in the section that the row does not name are
   candidates, not scope.
2. Branch `lot-<n>-<slug>` from `main`. Only one lot at a time touches shared files.
3. Before any code, add `## Lot <n>: the boundary` to STATUS.md: what is in, and a
   `## Follow-ups (out of lot <n>)` list that grows as you go, each item with its reason.
4. Leave room for what later lots need (the dependency table) without building it.
5. When it ships: the row says **Done**; STATUS.md gets "Lot <n>: what was verified" and
   "what was not verified"; the lot's section in docs/brainstorm.md shrinks to a short
   summary, like lot 1's; decisions taken during the lot go under Decided.

## graphify

If graphify is installed (`uv tool install graphifyy`), `graphify update .` builds a
code graph in `graphify-out/` (ignored by git, no LLM, about a second). Git hooks keep it
current after each commit and branch switch once `graphify hook install` has run.

- For a question about how the code fits together, run `graphify query "<question>"`
  first, or `graphify path "<A>" "<B>"` and `graphify explain "<name>"`. They return a
  small subgraph, cheaper than reading many files.
- Read `graphify-out/GRAPH_REPORT.md` only for a broad architecture review.
- After changing code by hand outside a commit, run `graphify update .`.
