# publishing

Publishing a piece online (lot 9). The owner of a project publishes its piece (redact
mode's text, figures and citations) at an address anyone can open, `<APP_URL>/a/<id>-<slug>`,
as a **snapshot**: editing the project changes nothing online until the owner publishes
again, at the same address. Publishing at a link or publicly is on unless the operator
sets `PUBLISHING=off` (it was off by default until lot 7, which gave the operator reports
and removal); publishing for friends (lot 5) needs no setting, since only the author's
friends, signed in, can read it.

What goes into a snapshot is decided in [`core/src/publishing.ts`](../../../core/src/publishing.ts):
the piece as core's `assemblePiece` builds it for an export, each chart with only the
columns it draws (`chartColumns`, `cleanPublishedTable`), and each figure resolved here.
The page is rendered by [`page-html.ts`](page-html.ts); the script that makes its charts
interactive is the web app's reader entry ([`web/src/reader`](../../../web/src/reader/main.ts)).

The page is in the **piece's language** (lot 6), whatever the reader's settings: the
snapshot keeps `lang` (the project's `writing.language` when it was published), the page
says it in `<html lang>`, and its own words (reading time, dates, "Notes", "References",
"Back to the text", "Published with") come from core's `pieceTerms`, in English or
French; any other language uses the English words. The friends' sign-in page follows the
same language. Snapshots from before lot 6 have no `lang` and read as English.

**Figures** (lot 34): the snapshot numbers their captions when the layout says so (core's
`numberedCaption`), and keeps each block's own `display`; the page places each figure with
core's `figureDisplay` and `figureCss` (its width and side as a style attribute, the border
as `data-border`) and puts its caption above or below. Snapshots from before lot 34 have no
`figures` in their layout, and their figures keep the reader's look. Page breaks and the
first page of each section are the printed piece's, not the page's.

**Structure** (lot 36): the snapshot keeps the front matter (`front`, absent when there is
none and on pieces published before), and a section with a hidden heading has `heading:
''`, which the page leaves without one. Each block is a `piece__block` holding its figure
and its text (lot 37: the text after it runs on beside a wrapped figure); on a narrow screen a
wrapped figure takes the whole width. The link preview's description is the abstract's
opening words when there is one.

**Lot 37**: the snapshot's `front.authors` is a list of `{name, affiliation}` (a lot 36
snapshot's line of text reads as one author); the page writes the names with the numbers of
their affiliations, then the affiliations, each in its text type. The text after a figure
on a side runs beside it until the next figure (`piece__block--figure` clears) or the
section's end.

## Routes

| Method | Path | Who | Dispatches |
|---|---|---|---|
| `GET` | `/api/projects/:id/publication` | members (and share links) | `GetPublicationQuery` |
| `PUT` | `/api/projects/:id/publication` | the owner | `PublishCommand` |
| `DELETE` | `/api/projects/:id/publication` | the owner | `UnpublishCommand` |
| `GET` | `/api/a/:ref` | anyone (friends: the author's friends) | `GetPublishedPageQuery` |
| `GET` | `/api/a/:id/:version/:name` | anyone (friends: the author's friends) | `GetPublishedFileQuery` |
| `GET` | `/api/publications/friends` | signed in | `ListFriendArticlesQuery` |

People open `/a/…`, not `/api/a/…`: nginx (`web/nginx.conf.template`) and Vite in
development forward `/a/` to the API.

## Commands

- `PublishCommand`: `{ audience: "link" | "public" | "friends", charts: [{ capsuleId, table, still }], boardVersion }`.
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
  answers `PUBLISHING_BUSY` (an in-memory lock per project). `PUBLISHING_OFF` for a link or
  public audience when publishing is off (friends publishes either way); `OWNER_ONLY`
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
  shows their citation to everyone. `enabled` says whether a link or public audience is
  offered (`PUBLISHING` is not `off`); `canPublish` is true for the owner, who can always publish for
  friends.
- `GetPublishedPageQuery`: the page, as HTML: 200; 410 once unpublished or its project
  deleted, or removed by the operator (lot 7, a page that says so); 404 for an unknown address, or a link or public piece with publishing off. A
  piece for friends answers a signed-out visitor 401 with a page that links to sign-in
  (and back), or 410 when it is gone, and 404 to someone signed in who is neither the
  author's friend nor a member of the project, so it does not say a piece is there. It names its author ("By …"); the others do not. Error pages are
  HTML too, since people open the address in a browser. `Cache-Control: no-cache` (a
  friends piece: `private, no-cache`), so taking a piece down takes effect at once.
- `GetPublishedFileQuery`: a chart's still or a copied picture, while the piece is
  published, at its current or previous version, to whoever may read the page.
  `Cache-Control: public, max-age=3600` (a friends piece: `private`). None once the page
  is removed (lot 7).
- `ListFriendArticlesQuery` (lot 5): what your friends publish for friends, and publicly
  when publishing is on, newest first, with the author and an estimate of reading time.
  Link pieces are not listed: their address is the whole of their privacy. Nor are removed
  ones (lot 7).

## Events

- `ProjectDeletedEvent` (from projects): the piece of a deleted project is unpublished,
  after any publish of it that is running.
- `OwnershipTransferredEvent` (from sharing, lot 5): the publication's `owner_id` follows
  the project, so the piece is the new owner's (and a friends piece reaches their friends).

## Tables

| Entity | Table | Notes |
|---|---|---|
| `PublicationEntity` | `publication` | One per project (`project_id` unique, cascades). `id` is the public id, 12 random letters and digits. `snapshot` is core's `Snapshot` as JSON, null once unpublished. `version` counts publishes and unpublishes and names the files' folder; `board_version` and `title` are the board's version and the project's title when published (for `stale`). `audience` is `link`, `public` or `friends` (lot 5), checked by the command, not the table, which is why lot 5 needed no table rebuild. `owner_id` is the project owner's, and the friends check reads it. `removed_at` (lot 7) is set by [moderation](../moderation/README.md) when the operator removes the page; `files_size` (lot 7) is the bytes of its files, for the [quota](../quota/README.md). |

## Rules

- **Everything on the page is escaped.** The text comes from core's Markdown tree (no node
  for HTML; links only http, https and mailto, marked `nofollow ugc`); chart data is in a
  JSON island with `<`, `>` and `&` escaped.
- **A strict Content-Security-Policy on every page**: scripts, styles, fonts (the piece's
  Newsreader, preloaded, lot 11) and pictures from the site only, no inline script, no
  framing, no forms. Style attributes are allowed because
  the charts' tooltips use them. While developing (`READER_ASSETS=dev`, set by
  `npm run dev`), Vite's injected styles and socket are allowed too.
- **Nothing reaches another site from a reader's browser**: pictures from other sites are
  links, not images.
- **Link and friends audiences are not indexed**: `<meta name="robots" content="noindex">`
  and `X-Robots-Tag: noindex`, on the page and its files. Public pages are.
- **Who may read is checked in code, on every request** (`PublishingService.readable`): a
  friends piece is for its author, the author's friends (asked of
  [friends](../friends/README.md) at that moment, so ending a friendship ends the access)
  and the project's members, who see in the app that it is published and where.
- **Only the owner at the moment of saving publishes.** The publish transaction checks
  `project.owner_id` again, so a transfer that lands while the charts are on their way
  makes the publish fail with `OWNER_ONLY` instead of leaving the piece with the old
  owner. Moving a publication on a transfer copies the project's owner as it is then.
- **A removed page cannot be published again** (lot 7): `PublishCommand` answers
  `PAGE_REMOVED`, checked before the charts are drawn and again in the transaction, until
  the operator restores it. Its owner sees why in the publish dialog.
- **Every page links to a report form** (lot 7), `<APP_URL>/report/<id>`, in the footer,
  marked `nofollow`.
- **Publishing counts against the owner's quota** (lot 7): the new snapshot and files,
  minus the ones they replace.
- **The snapshot never reads the board again**: a page shows what was published, even if
  the capsules, the sources or the data change or go.
