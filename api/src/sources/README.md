# sources

The source library (lot 2): one per account. Your friends see its sources (lot 5), except
the ones marked **Hide from friends**, and never your notes or documents. A source has citation fields,
a private note, a "to check" note, tags, a visibility and at most one stored document. This
module owns the library routes, what a project's members see of the sources it cites, and
the documents on disk. The citation rule on capsules belongs to [board](../board/README.md),
JSON import and export to [exchange](../exchange/README.md), and the field rules (cleaning,
kind guessing, duplicates, document types) to [`core/src/sources.ts`](../../../core/src/sources.ts).

## Routes

| Method | Path | Who | Dispatches |
|---|---|---|---|
| `GET` | `/api/sources` | signed in | `ListSourcesQuery` |
| `GET` | `/api/sources/friends` | signed in | `ListFriendSourcesQuery` |
| `POST` | `/api/sources/:sid/copy` | signed in, a friend of the source's owner | `CopyFriendSourceCommand` |
| `POST` | `/api/sources` | signed in (`SignedInGuard`) | `AddSourceCommand` |
| `PATCH` | `/api/sources/:sid` | the source's owner | `UpdateSourceCommand` |
| `DELETE` | `/api/sources/:sid` | the source's owner | `DeleteSourceCommand` |
| `PUT` | `/api/sources/:sid/file` | the source's owner (`SignedInGuard` first) | `SetSourceFileCommand` |
| `DELETE` | `/api/sources/:sid/file` | the source's owner | `RemoveSourceFileCommand` |
| `GET` | `/api/sources/:sid/file` | the source's owner | `GetSourceDocumentQuery` |
| `GET` | `/api/sources/:sid/text` | the source's owner | `GetSourceTextQuery` (lot 33) |
| `POST` | `/api/sources/:sid/text` | the source's owner | `ReadSourceTextCommand` (lot 33) |
| `GET` | `/api/sources/text-search?q=` | signed in | `SearchSourceTextQuery` (lot 33) |
| `GET` | `/api/projects/:id/sources` | viewer | `ListProjectSourcesQuery` |
| `GET` | `/api/projects/:id/sources/:sid/file` | viewer | `GetProjectSourceDocumentQuery` |

`POST /api/sources` takes JSON `{ source, reuse }`, or a form with `file`, `source` (the
fields as JSON text) and `reuse` (`"true"`). It answers 201 with a new source, or 200 when
`reuse` returned one you already had. `GET /api/sources/export` belongs to exchange.

## Commands

- Lot 33: `AddSourceCommand` (with a document), `SetSourceFileCommand` and
  `RemoveSourceFileCommand` schedule the reading of the document's text once the row is
  written ([text](#the-text-of-documents-lot-33)).
- `ReadSourceTextCommand` (lot 33): reads a document's text now when it is not read yet
  (stored before lot 33): yours, or one a project you are in cites (`projectId`, for mcp's
  `read_source`), like its document. `ReadAllSourceTextsCommand`: every document not read
  yet, for `npm run sources:text` (run by `scripts/deploy.sh` after each deploy; it reads
  nothing once all are read).

- `AddSourceCommand`: a source from fields, a document, or both. The kind is guessed when
  it is not given, and a document's title defaults to its file name.
- `UpdateSourceCommand` edits the fields (flat, or nested under `source`).
  `DeleteSourceCommand` deletes the source and its document. `SetSourceFileCommand`
  attaches or replaces the document, and `RemoveSourceFileCommand` removes it.
- `CopyFriendSourceCommand` (lot 5): a friend's source into your library, without their
  note, check note or document, with `copiedFrom` set to their name. When you have it
  already (the same DOI, ISBN or link), yours comes back instead: 200 and `reused`,
  instead of 201.

## Queries

- `ListSourcesQuery`: your library, most recently changed first, each source with the
  projects you are a member of that cite it.
- `ListFriendSourcesQuery` (lot 5): your friends' sources that are not hidden from
  friends, with their owner, and without `note`, `check`, `visibility`, `file` or
  `copiedFrom`.
- `GetSourceDocumentQuery`: the document of one of your sources.
- `ListProjectSourcesQuery`: the sources a project cites, with their owner's name.
- `GetProjectSourceDocumentQuery`: the document of a source the project cites, whoever owns it.

## Events

- `CitedSourcesChangedEvent`, published by the update, delete, set-file and remove-file
  commands with every project that cites the source, deleted ones included.
  [live-events](../live-events/README.md) sends `sources` to each.

## Tables

| Entity | Table | Notes |
|---|---|---|
| `SourceEntity` | `source` | Cascades from its owner in `user`. `authors` and `tags` are JSON arrays. `visibility` is `friends` (the default) or `private`, by a check constraint. `copied_from` (lot 5) is the name of the friend a source was copied from, null otherwise. `file_name`, `file_mime`, `file_size` and `file_hash` describe the document. Indexed by owner, and by owner and file hash. |
| `SourceTextEntity` | `source_text` (lot 33) | The text of a source's document: `status` (`ok`, `empty`, `unsupported`, `failed`, by a check constraint), `reason`, `unit` (`page`, `part`, `chapter`), `pages` (JSON), `chars`, and `file_hash`, the document it was read from. Cascades from `source`. Each page is also a row of `source_text_index`, an FTS5 table with no entity (`unicode61`, accents removed), emptied by the trigger `source_text_gone` when the text row goes. Not counted in the quota: it is read from documents that are. |
| `ProjectSourceEntity` | `project_source` | Primary key `(project_id, source_id)`, cascading from both, so deleting a source or a project removes its rows. Written by projects' `syncProjectSources`. |

A document is stored on disk at `DATA_DIR/sources/<owner id>/<source id>`.

## The text of documents (lot 33)

[`text/read-text.ts`](text/read-text.ts) reads a document's text: PDF page by page (unpdf,
MIT, pdf.js inside, 60 s at most), Word (`.docx`) and OpenDocument text in parts of about
4,000 characters, EPUB chapter by chapter (its spine), plain text and Markdown in parts. At
most 2 million characters and 5,000 pages are kept; a zip that unpacks past 64 MB is
refused. Pictures, tables (read_dataset reads those), audio, old Word, RTF and spreadsheets
are not read, and say why; a PDF with no text layer (a scan) says so.

[`text/read-apart.ts`](text/read-apart.ts) runs that reading in a worker thread
([`text/read-text.worker.ts`](text/read-text.worker.ts)), so pdf.js never holds the API's
thread, and ends it after 60 seconds or past 1 GB of memory (the read then fails, and
says so). From the sources (the tests) there is no compiled worker, and it reads in place.

[`text/source-text.service.ts`](text/source-text.service.ts) reads one document at a time,
in the background, outside any transaction, then writes the text and its index rows in one
transaction, unless the document changed meanwhile (its replacement's read does it: a read
waiting its turn is shared, a running one is not). The search reads only the text of a
source's current document. A
search (`search`) wants every word, or the start of one, in one page, ranked by FTS5's
`bm25`, a passage per source with the words found between `\u0002` and `\u0003`.

## Rules

- **Quota** (lot 7). A document counts against its owner's storage: adding one, or
  replacing one with a larger one (the difference), answers 413 `QUOTA_EXCEEDED` over
  `QUOTA_MB` ([quota](../quota/README.md)), checked inside the transaction that stores it
  (lot 12). Since lot 12 an entry's text counts too: adding, changing or copying an entry
  is refused once the owner stores more than 110% of their quota, and counts against
  their hour of writing (429 `WRITE_LIMIT`).
- **A library is yours.** Every `/api/sources/:sid` route answers 404 for a source that
  is not yours, as if it did not exist ([`own-source.ts`](own-source.ts)), except the copy,
  which answers 404 for a source that is hidden from friends or whose owner is not your
  friend.
- **Friends see the citation, nothing else.** A friend's source never carries its note,
  check note or document, and is read-only: to change it, copy it.
- **Members see what the project cites, not the owner's notes.** The project's list leaves
  out `note`, `check` and `visibility` ([`source-library.service.ts`](source-library.service.ts)).
  A document is served through a project only if the project cites that source
  ([`queries/get-project-source-document/get-project-source-document.handler.ts`](queries/get-project-source-document/get-project-source-document.handler.ts)).
- **Fields are checked strictly** by core's `cleanSourceFields`, and a source needs a
  title or a link. Either failure is a 400 `INVALID_SOURCE`.
- **Choosing a kind settles it.** An edit that sets `kind` without `kindUnsure` clears
  `kindUnsure`. ([`commands/update-source/update-source.handler.ts`](commands/update-source/update-source.handler.ts))
- **Reuse.** With `reuse`, a source of yours with the same DOI, ISBN or link, or failing
  that the identical file (same SHA-256), comes back instead of a copy. Without it, every
  add makes a new source. ([`commands/add-source/add-source.handler.ts`](commands/add-source/add-source.handler.ts))
- **Documents.** Only core's `DOCUMENT_TYPES` (PDF, images, Word, OpenDocument, RTF, EPUB,
  text, Markdown, CSV, TSV and JSON, spreadsheets, audio), by declared type, or by extension when the
  browser only says `octet-stream`. HTML and SVG are refused: they can carry scripts. Over
  `MAX_DOCUMENT_MB` (30), a document is refused before its body is read. A download
  carries the file's hash as `ETag` (`private, no-cache`, 304 when current), and PDFs,
  images and audio open inline. ([`source-documents.service.ts`](source-documents.service.ts))
- **Files stay outside transactions, and follow the row.** Adding writes the document
  first, then the row, and removes the document if the row fails. Replacing or removing a
  document renames the current one aside, writes the row, and only then deletes it; if the
  row fails, the old document is put back (`replace` and `detach` in
  [`source-documents.service.ts`](source-documents.service.ts)). Changes to one document
  run one after the other (a queue in memory: one API process owns `DATA_DIR`). Deleting a source removes
  the row, then the document. Path segments must match `^[\w-]+$`.
- **Deleting a source** leaves the capsules that cited it with a dangling `sourceId`.
- **A dataset is a source** (lot 8): a CSV, TSV or JSON document, usually of kind
  `statistics`. A chart on a capsule reads the source the capsule cites, in the browser,
  through these same download routes. Nothing here parses the file.

## Lot notes

- The whole module is lot 2. Capsules saved before lot 2 have no `sourceId` or `locator`.
- Lot 8 added TSV and JSON to the document types; nothing else changed here.
- `visibility` (**Hide from friends**) was stored from lot 2 and is read since lot 5, by
  the friends routes and by publishing (`privateSources`). `kindUnsure` marks weak guesses
  for lot 3's AI to settle.
- Lot 5 added the friends routes and `copied_from`; sources saved before have none.
- The web app uses every route: the library page, the source picker in the capsule form,
  files and links dropped on a board, and the documents opened from a capsule
  ([web/README.md](../../../web/README.md#the-library)).
