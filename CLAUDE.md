# paperclip

A research board for writing: a NestJS API (`api/`), a React PWA (`web/`) and the board
code they share (`core/`), with one SQLite file. Start with README.md (how to run),
docs/architecture.md (how it works), STATUS.md (what is done and what was deliberately
left out). Each API module's README is the authority for that module.

## Commands

- `npm run dev`: builds, migrates, then API on 8787 (rebuilt on change) and web on 5173.
  Emails print in the terminal.
- `npm run check`: type-check, lint, tests, build, and the OpenAPI file and web types are
  current. Run it before every commit and show its output.
- `npm run db:migrate`: idempotent. The API never migrates on boot.
- `npm run openapi:export`: after any route or DTO change. Commit `api/openapi.json` and
  `web/src/server/schema.d.ts` with it.
- `/new-module`, `/new-command`, `/new-query` (`.claude/commands/`): how a use case is added.

## Rules

- **Controllers only dispatch** through `CommandBus` and `QueryBus`: writes are commands,
  reads are queries, one folder each in `api/src/<module>/commands|queries/<action>/`. ESLint
  enforces it; never disable it inline.
- **Every transaction is `dataSource.transaction(...)`** (serialized for SQLite, checked by a
  guardrail test), and awaits the database and nothing else: files, mail and network go
  outside it. A race is caught by the SQL (a guarded `WHERE`, a unique index).
- `applyOp` in `core/src/ops.ts` must stay deterministic: no clock, no randomness, no
  locale-dependent sorting anywhere in `core/` (a guardrail test; `newId` is the one
  exception). Clients and the API replay the same log. An op change comes with a test in
  `core/test/ops.test.ts`.
- `core/` and `web/` use erasable syntax only (no enums, no parameter properties), and their
  relative imports keep the `.ts` extension.
- Every change to a board is an `Op`. Only `BoardService.applyOps` writes `project.state`
  after a project is created.
- A schema change is a new TypeORM migration in `api/src/migrations/` plus the entity, in the
  same change. A shipped migration is never edited.
- Errors a client acts on are `ApiError(code, message)`, with the code listed in
  `docs/API.md`.
- The web app calls the API only through `client` (`web/src/server/client.ts`), typed from
  the OpenAPI file. TanStack Query outside the board; the board keeps `ProjectSync`.
- Colours, spacing and type are tokens in `web/src/styles/tokens.css`. No raw colours in
  components or other stylesheets, so a design pass can swap the tokens.
- Work ships in lots (see STATUS.md). Scope that shows up mid-lot goes on the follow-up
  list with a reason, not into the diff.
- If behaviour changes, update the module README, README.md or docs/architecture.md in the
  same change.
- Conventional commits, lowercase, imperative, naming what a user would notice.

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
