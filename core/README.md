# core

The board model and everything the API and the browser must agree on: the operations, the
importer, the source library's rules, and the import and export formats. It runs on both
sides and does no I/O: no files, no network, no database. Storing, sending and showing
are the API's and the web app's jobs; core only says what a valid board, change or source
is, and what a change does.

## Files

| File | Holds |
|---|---|
| [`src/model.ts`](src/model.ts) | The board types (topics, capsules, trash), capsule kinds and statuses, `LIMITS`, id formats, `newId`, `byOrder`, `emptyBoard`, `TEMPLATES`, `summarize`, and `sourceIdsOf` (the sources a board cites, trash included). |
| [`src/ops.ts`](src/ops.ts) | `Op`, the nine changes a board accepts; `normalizeOp`, which checks a change from a client and fills in missing ids; `applyOp`; `OpError`. |
| [`src/importer.ts`](src/importer.ts) | `importBoard`, which rebuilds a board file field by field (paperclip exports, version 1 or 2, and the original `board.json`), and `remapSources`. |
| [`src/sources.ts`](src/sources.ts) | Source kinds; `cleanSourceFields`, strict for the API and lenient for imports; `completeSource`; kind guessing; DOI, ISBN and link normalization; duplicate keys; the document types a source may hold; citation display helpers. |
| [`src/exchange.ts`](src/exchange.ts) | The import format: finding the JSON in a pasted answer (`extractJson`), reading it into a draft for the preview (`readImport`), the three prompts, the library export, and the `ImportRequest` the preview sends to `POST /api/import`. |

[`test/`](test) has a test file for each of ops, importer, sources and exchange, plus the
determinism guardrail.

## Determinism

`applyOp` must give the same board in every browser and on the API, which replay the same
log. So nothing in `core/src` reads the clock, draws a random number, or sorts by locale.
[`test/determinism.test.ts`](test/determinism.test.ts) fails on `Date.now()`, `new Date()`,
`Math.random`, `getRandomValues`, `randomUUID`, `localeCompare` or `Intl.Collator`
anywhere in `core/src`. The one exception is the body of `newId`: ids are made before a
change is logged, never while it is replayed.

Time and author come in as arguments (`applyOp(board, op, { at, by })`), and ties sort by
id (`byOrder`). `applyOp` never modifies the board it is given, and returns the same object
when a change does nothing. The API relies on that to skip logging it.

## How it is loaded

`package.json` exports each file as `@paperclip/core/<name>`, with three conditions:
`source` (the TypeScript), `types` and `default` (the build in `dist/`).

- **The API** is CommonJS. It loads `core/dist/*.js`, which are ES modules, through
  `require(esm)`, and type-checks against `dist/*.d.ts`. So core must be built before the
  API runs or type-checks: `npm run dev`, `npm run build` and `npm run typecheck` build it
  first, and `npm run dev` rebuilds it on change.
- **Vite** (`web/vite.config.ts`) and **Vitest** (`api/vitest.config.mts`, and core's own
  tests) use `core/src` directly, and the web app type-checks with the `source`
  condition. They need no build.

`dist/` is ignored by git. The sources use erasable syntax only (no enums, no parameter
properties), and relative imports keep their `.ts` extension, which the build rewrites.

## Changing an op

1. Change the `Op` type, `normalizeOp` and `applyOp` in [`src/ops.ts`](src/ops.ts)
   together. A malformed change throws `OpError`, with a sentence a person can act on.
2. Keep the input untouched, and return the same board when nothing changes.
3. Add a test to [`test/ops.test.ts`](test/ops.test.ts) for the new behaviour, its no-op
   and its refusals.
4. Mind the log. The API keeps every applied op in `op_log`, clients replay entries with
   their own copy of core, and a device that was offline sends its queued ops later,
   possibly from an older build of the app. So an op in use keeps its meaning: add a field
   with a default, or a new op, rather than change what an existing one does.
5. The API takes ops as plain objects and leaves the checking to core, so it usually needs
   no change. The exception is an op that can point a capsule to a source: add it to
   `referencedSource` in [`api/src/board/board.service.ts`](../api/src/board/board.service.ts),
   which enforces the citation rule.
6. Run `npm run check`.
