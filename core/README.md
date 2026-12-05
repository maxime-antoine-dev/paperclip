# core

The board model and everything the API and the browser must agree on: the operations, the
importer, the source library's rules, and the import and export formats. It runs on both
sides and does no I/O: no files, no network, no database. Storing, sending and showing
are the API's and the web app's jobs; core only says what a valid board, change or source
is, and what a change does.

## Files

| File | Holds |
|---|---|
| [`src/model.ts`](src/model.ts) | The board types (topics, capsules with their tags and date since lot 6, trash), capsule kinds and statuses, `LIMITS`, id formats, `newId`, `byOrder`, `emptyBoard` and `inboxTitle`, `summarize`, and `sourceIdsOf` (the sources a board cites, trash included). |
| [`src/ops.ts`](src/ops.ts) | `Op`, the ten changes a board accepts (lot 4 added `updateWriting`); `normalizeOp`, which checks a change from a client and fills in missing ids; `applyOp`; `OpError`. |
| [`src/undo.ts`](src/undo.ts) | `inverseOf(before, op, after)` (lot 6): the changes that put a board back as it was before a change, which the web app dispatches to undo it. |
| [`src/runs.ts`](src/runs.ts) | What one call of an AI app changed (lot 30): `runShot(before, after, ops)` keeps the capsules, topics and writing settings it touched, before and after; `undoRun(board, shot)` gives the changes that put back what is still as the call left it, and counts what someone changed again since. |
| [`src/search.ts`](src/search.ts) | `parseQuery` and `capsuleMatches` (lot 6): words and `#tags`, without case or accents, as the board's search box and the search across projects both run them. |
| [`src/importer.ts`](src/importer.ts) | `importBoard`, which rebuilds a board file field by field (paperclip exports, version 1 or 2, and the original `board.json`), and `remapSources`. |
| [`src/sources.ts`](src/sources.ts) | Source kinds; `cleanSourceFields`, strict for the API and lenient for imports; `completeSource`; kind guessing; DOI, ISBN and link normalization; duplicate keys; the document types a source may hold; citation display helpers. |
| [`src/ai.ts`](src/ai.ts) | Lot 30: `capsuleIssues` and `changeWarnings`, what looks inconsistent on a capsule (marked in the outline, said to an app after its changes). AI providers (lot 3), which of a provider's models are for chat and which to start on, the actors an AI's changes are credited to, the board outline an AI reads, and `describeOps`, a list of changes in plain words. |
| [`src/data.ts`](src/data.ts) | Reading a dataset (lot 8): CSV and TSV (separator, quotes, header row, decimal mark, encoding, all guessed and overridable) and JSON (records, `{columns, rows}`, an object of lists, a list picked by path); numbers and dates parsed without a locale; column types; `DATA_LIMITS`; `tableToCsv`; `summarizeTable`, what an AI is shown. |
| [`src/steps.ts`](src/steps.ts) | The steps that shape a table before it is drawn (hide, rename, retype, filter, sort, top N, replace, group, wide to long and back, a computed column), the formula language, and `runSteps`, which skips and reports a step whose column is gone. |
| [`src/charts.ts`](src/charts.ts) | Lot 35: six more kinds (`timeline`, a chronology with `end` for periods; `treemap`, `radar`, `boxplot`, `sankey`, `waterfall`), their roles, checks and guesses. The chart format stored on a capsule, `cleanChart`, the kinds a table allows (`kindFits`), roles and their guesses (`suggestRoles`), number and date formatting per language, colour checks (contrast, colours too close), and a chart's source caption (`sourceCaption`, `sourceLabel`). |
| [`src/chart-option.ts`](src/chart-option.ts) | Lot 35: a chronology and a waterfall as ECharts custom series (periods and steps as floating bars, events as marks), a treemap, a radar with a round scale per measure, box plots from quartiles (`quantile`, outliers past 1.5 times the middle half), and flows that draw starts and ends apart when they loop (`flowLoop`). `drawChart`: a chart and its table into an ECharts option object (without importing ECharts, so the server can draw the same chart), or a table, a big number, or the problems that stop it. Colours come in as a theme. |
| [`src/markdown.ts`](src/markdown.ts) | The written text of a capsule (lot 4): a small Markdown (paragraphs, emphasis, strong, http(s) and mailto links, quotes, lists, small headings) parsed into a tree that every output renders, so no output takes HTML from an author; `countWords`, `escapeMarkdown`. |
| [`src/markdown.ts`](src/markdown.ts) (lot 36) | Cross-references, `{fig:<capsule id>}` and `{sec:<topic id>}` (`xref`), found with `xrefsIn` and replaced with `resolveXrefs`; a brace that would read as one is escaped. |
| [`src/markdown.ts`](src/markdown.ts) (lot 27) | Also notes of the author's own, `^[…]` (`note`, and the `ref` an assembled piece puts in their place), `##` and `###` headings (`level`), `notesIn`, and `inlineMarkdown` and `blocksMarkdown`, which write a tree back as Markdown. |
| [`src/layout.ts`](src/layout.ts) | Lot 37: the subtitle, authors, affiliation and abstract text types. Lot 36: `keep` and `wrap` in a capsule's `display`; `figureDisplay` says whether the text wraps (a side only, at most `WRAP_MAX_WIDTH`), and `figureCss` floats it. Lot 34: the figures' part of the layout (width, side, caption place, numbering, label, border), `firstLine` in each style and `sectionBreak` on the page, a capsule's own `display` (`cleanDisplay`), and `figureDisplay` and `figureCss` that every output places figures with. A document's styles (lot 26): the text types, each style's font, size, weight, slant, underline, colour, capitals, alignment and spacing, and the page (size, margins, title page, numbers, header, footer, contents). The presets' sheets, `layoutOf` (the preset's sheet with the board's changes), `cleanLayoutPatch` and `storedLayout` (what a board keeps: only what differs, `null` putting a setting back), `styleCss`, and `LAYOUT_GUIDE` for AI apps. |
| [`src/fonts.ts`](src/fonts.ts) | The twelve font families a style may use (lot 26), their CSS families and where their files are served (`/doc-fonts/`, fetched by `scripts/doc-fonts.mjs`). |
| [`src/writing.ts`](src/writing.ts) | Lot 37: the authors as a list (`Author`, `authorsOf`, `cleanAuthors` in `cleanWriting`) and the byline every output writes (`bylineOf`, `bylineLines`). Lot 36: the front matter (`FRONT_KEYS`, `piece.front`), a section's `title`, `hidden` and `newPage`, cross-references resolved before notes are numbered, "Ibid." and `shortNoteText`, a figure's own `caption` in `numberedCaption`, a source line without links, and `piece.checks` (`PieceCheck`, `opensWithLink`). Lot 34: `figureNumbers` and `numberedCaption`, a figure's number and "Figure 2." before its caption. Writing (lot 4): the presets (topics, citation style and how the piece is exported), a project's writing settings and `cleanWriting`, the piece's language and its own words (`PIECE_LANGS`, `pieceTerms`, and `presetTopics` in French; lot 6), notes and references in three citation styles, and `assemblePiece`, the piece in board order that the editor, the exports, the AI and published pages all read, with its section headings and annex as they are written out. |
| [`src/piece-markdown.ts`](src/piece-markdown.ts) | `pieceMarkdown` (lot 32): the piece as Markdown, for the Markdown export and AI apps' `read_piece`, the figures written by the caller; one section with its notes, and the capsule of each block, on request. |
| [`src/prompts.ts`](src/prompts.ts) | Writing prompts (lot 4): the built-in ones, `cleanPrompt`, the variables a prompt can use and `promptVariables`, which fills them from the board for a block, a section or the whole piece. |
| [`src/publishing.ts`](src/publishing.ts) | Publishing (lot 9): the audiences, `PUBLISH_LIMITS`, the columns a chart publishes (`chartColumns`) and the check of a table the browser sends (`cleanPublishedTable`), and `snapshotOf`, the piece as a published page keeps it. |
| [`src/moderation.ts`](src/moderation.ts) | Reports of published pages (lot 7): `REPORT_REASONS` with their labels and help, `isReportReason`, and `REPORT_LIMITS`. |
| [`src/exchange.ts`](src/exchange.ts) | The import format: finding the JSON in a pasted answer (`extractJson`), reading it into a draft for the preview (`readImport`), the three prompts, the library export, and the `ImportRequest` the preview sends to `POST /api/import`. |

[`test/`](test) has a test file for each of ops, undo (with search), importer, sources,
exchange, data, steps, charts, markdown, writing, prompts and publishing, plus the
determinism guardrail; lot 30 added runs (an app's call undone, its warnings) and lot 32
the piece as Markdown.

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
