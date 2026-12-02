# exchange

JSON files in and out: board files (a project and the sources it cites), library files,
and applying what someone kept in the import preview. It owns no table: it writes through
[projects](../projects/README.md), [board](../board/README.md) and
[sources](../sources/README.md). Reading the import format into a draft happens in the
browser, with core's [`exchange.ts`](../../../core/src/exchange.ts). The API only receives
the choices made in the preview.

## Routes

| Method | Path | Who | Dispatches |
|---|---|---|---|
| `POST` | `/api/projects`, with `import` | signed in | `ImportBoardCommand` (the route is in projects) |
| `POST` | `/api/import` | signed in; editor of the target project, when the target is one | `ApplyImportCommand` |
| `GET` | `/api/projects/:id/export` | viewer | `ExportProjectQuery` |
| `GET` | `/api/sources/export?ids=<a,b>` | signed in | `ExportLibraryQuery` |

## Commands

- `ImportBoardCommand`: a new project from a board file: a paperclip export (format
  version 1 or 2) or the original `board.json`. Its title is the one given, else the
  file's, else "Imported board". Answers the warnings. A file that is not a board is a 400
  `INVALID_IMPORT`.
- `ApplyImportCommand`: sources into your library, and topics and capsules into an
  existing project, a new project, or nowhere (`target.kind` is `library`). Answers how
  many were added and reused.

## Queries

- `ExportProjectQuery`: the board file, `format: "paperclip-board"`, `formatVersion: 2`,
  with the sources its capsules cite.
- `ExportLibraryQuery`: a `paperclip-library` file: your whole library, or the ids listed.

## Events

- `ApplyImportHandler` publishes board's `BoardChangedEvent` when it adds to an existing project.

## Rules

- **All or nothing.** `ApplyImport` runs in one transaction. In an existing project, its
  topics and capsules go through `BoardService.applyOps`; if any change is refused, the
  whole import fails with `INVALID_IMPORT`.
  ([`commands/apply-import/apply-import.handler.ts`](commands/apply-import/apply-import.handler.ts))
- **`use` must be your own source.** A source picked as already in the library must be in
  yours, or the request fails.
- **"To check".** With `markToCheck`, sources with no check note get `IMPORT_CHECK_SOURCE`,
  and every capsule gets `IMPORT_CHECK_CAPSULE`.
- **Where capsules go.** A capsule without a topic of its own goes to `target.topicId` in
  an existing project, or to the inbox of a new one.
- **Limits.** At most 2000 sources, 200 topics and 5000 capsules per import, keys of at
  most 100 characters, and at least one item ticked. ([`import-request.ts`](import-request.ts))
- **A new project starts at version 0.** Both imports build the board with core's
  `applyOp` and create the project with it, so its log starts empty.
- **Board files are untrusted.** Core's `importBoard` rebuilds every field. A version 2
  file's sources are matched to your library: the same id if that source is already yours
  (your own export, back on this server), else the same DOI, ISBN or link, else a new
  source, cleaned leniently, with warnings. At most 2000. A capsule whose source is not
  matched loses the link, with a warning (`remapSources`), so an imported board cites only
  your own sources.
  ([`commands/import-board/import-board.handler.ts`](commands/import-board/import-board.handler.ts),
  [`../sources/source-library.service.ts`](../sources/source-library.service.ts))
- **A project export shows only your notes.** Your own sources come with their note, check
  and visibility. Other people's come as their citation, with an empty note and check.
  ([`queries/export-project/export-project.handler.ts`](queries/export-project/export-project.handler.ts))
- **Documents are in no file.** An export lists a document's name, type and size, not its content.
- A library export ignores ids that are not in your library.

## Lot notes

- Board format version 2, the library format and `POST /api/import` came with lot 2.
  Version 1 files and the original `board.json` still import.
- The import preview is the web app's import dialog (library page and project menu), and
  the published format is [docs/import-format.md](../../../docs/import-format.md).
