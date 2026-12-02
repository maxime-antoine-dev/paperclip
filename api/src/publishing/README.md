# publishing

Publishing a piece online (lot 9). The owner of a project publishes its piece (redact
mode's text, figures and citations) at an address anyone can open, `<APP_URL>/a/<id>-<slug>`,
as a **snapshot**: editing the project changes nothing online until the owner publishes
again, at the same address. Off unless the operator sets `PUBLISHING=on`.

What goes into a snapshot is decided in [`core/src/publishing.ts`](../../../core/src/publishing.ts):
the piece as core's `assemblePiece` builds it for an export, each chart with only the
columns it draws (`chartColumns`, `cleanPublishedTable`), and each figure resolved here.
The page is rendered by [`page-html.ts`](page-html.ts); the script that makes its charts
interactive is the web app's reader entry ([`web/src/reader`](../../../web/src/reader/main.ts)).

## Routes

| Method | Path | Who | Dispatches |
|---|---|---|---|
| `GET` | `/api/projects/:id/publication` | members (and share links) | `GetPublicationQuery` |
| `PUT` | `/api/projects/:id/publication` | the owner | `PublishCommand` |
| `DELETE` | `/api/projects/:id/publication` | the owner | `UnpublishCommand` |
| `GET` | `/api/a/:ref` | anyone | `GetPublishedPageQuery` |
| `GET` | `/api/a/:id/:version/:name` | anyone | `GetPublishedFileQuery` |

People open `/a/…`, not `/api/a/…`: nginx (`web/nginx.conf.template`) and Vite in
development forward `/a/` to the API.

## Commands

- `PublishCommand`: `{ audience: "link" | "public", charts: [{ capsuleId, table, still }], boardVersion }`.
  The server assembles the piece from the board and the sources it cites; the browser
  sends only what it alone can make, each chart's table after its steps and its still
  picture (a PNG, base64, at most 2 MB), and the board version it drew them from. The
  server publishes only from that version (else `PUBLISHING_BUSY`), so the text and the
  charts come from the same board. A table is checked and cut to the columns the
  chart draws, whatever the browser sent; a chart sent without one says on the page that
  it could not be drawn. Uploaded pictures are copied; pictures on other sites become
  links. The files are written to `DATA_DIR/published/<id>/<version>/` before the row is
  saved (outside the transaction), the row with a guarded `WHERE version = …` that also
  checks the project was not deleted meanwhile. The current and the previous version's
  folders are kept, older ones go, so a reader who opened the page just before a new
  publish still gets its pictures. A second publish of the same project while one runs
  answers `PUBLISHING_BUSY` (an in-memory lock per project). `PUBLISHING_OFF` when publishing is off; `OWNER_ONLY`
  for members; `INVALID_REQUEST` for a bad audience, table or picture, or a piece with
  nothing in it yet.
- `UnpublishCommand`: the snapshot and its files go; the row stays, so the address stays
  and answers 410 until the owner publishes again. It waits for a publish that is running
  and moves the version, so a publish that raced it fails instead of putting the piece
  back. Works with publishing turned off since. Answers the status with `privateSources`,
  since the dialog stays open, ready to publish again.

## Queries

- `GetPublicationQuery`: whether it is published, its address and audience, when, and
  `stale` when the board changed since (its version moved) or the project was renamed. The owner also gets
  `privateSources`, the sources the piece cites that are hidden from friends: publishing
  shows their citation to everyone. `enabled` and `canPublish` say what the app offers.
- `GetPublishedPageQuery`: the page, as HTML, for anyone: 200; 410 once unpublished or its
  project deleted; 404 for an unknown address or with publishing off. Error pages are HTML
  too, since people open the address in a browser. `Cache-Control: no-cache`, so taking a
  piece down takes effect at once.
- `GetPublishedFileQuery`: a chart's still or a copied picture, while the piece is
  published, at its current or previous version.

## Events

- `ProjectDeletedEvent` (from projects): the piece of a deleted project is unpublished,
  after any publish of it that is running.

## Tables

| Entity | Table | Notes |
|---|---|---|
| `PublicationEntity` | `publication` | One per project (`project_id` unique, cascades). `id` is the public id, 12 random letters and digits. `snapshot` is core's `Snapshot` as JSON, null once unpublished. `version` counts publishes and unpublishes and names the files' folder; `board_version` and `title` are the board's version and the project's title when published (for `stale`). `audience` is `link` or `public`, checked by the command, not the table, so a later lot can add one without a table rebuild. |

## Rules

- **Everything on the page is escaped.** The text comes from core's Markdown tree (no node
  for HTML; links only http, https and mailto, marked `nofollow ugc`); chart data is in a
  JSON island with `<`, `>` and `&` escaped.
- **A strict Content-Security-Policy on every page**: scripts, styles and pictures from the
  site only, no inline script, no framing, no forms. Style attributes are allowed because
  the charts' tooltips use them. While developing (`READER_ASSETS=dev`, set by
  `npm run dev`), Vite's injected styles and socket are allowed too.
- **Nothing reaches another site from a reader's browser**: pictures from other sites are
  links, not images.
- **Link audience is not indexed**: `<meta name="robots" content="noindex">` and
  `X-Robots-Tag: noindex`, on the page and its files. Public pages are.
- **The snapshot never reads the board again**: a page shows what was published, even if
  the capsules, the sources or the data change or go.
