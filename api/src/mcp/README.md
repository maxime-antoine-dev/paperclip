# mcp

paperclip as an MCP server (lot 3): an AI app (Claude, ChatGPT, anything that takes MCP
connectors) signs in to someone's account and works on their boards and library as them.
The OAuth server is Better Auth's `mcp()` plugin ([`auth.ts`](../auth/auth.ts)); this module
serves `/api/mcp`, its tools, and the list of connected apps.

## Routes

| Method | Path | Who | Dispatches |
|---|---|---|---|
| `POST` | `/api/mcp` | an app's bearer token | the tools below ([`mcp.route.ts`](mcp.route.ts), outside Nest, like `/api/auth`) |
| `GET` | `/api/apps` | signed in | `ListAppsQuery` |
| `DELETE` | `/api/apps/:clientId` | signed in | `DisconnectAppCommand` |
| `POST` | `/api/projects/:id/app-runs/undo` | editor | `UndoAppRunsCommand` (lot 30) |

The discovery and OAuth routes are listed in [docs/API.md](../../../docs/API.md#the-mcp-connector-lot-3).

## Tools

Built per request for the person and the app the token names
([`mcp-server.service.ts`](mcp-server.service.ts)); each dispatches a query or command.

| Tool | Dispatches | What it does |
|---|---|---|
| `list_projects` | `ListProjectsQuery` | The projects the person can open, with their role. |
| `read_board` | `ReadBoardQuery` | A board's outline, or some capsules in full (with their picture and chart, since lot 25). Members only. |
| `search_library` | `SearchLibraryQuery` | The person's sources whose fields hold every word, and (lot 33) the passages of their documents that do, with the page. |
| `read_source` | sources' `ReadSourceTextCommand`, then `ReadSourceQuery` | A source's fields and its document's text: the first pages, the pages asked for, or the passages holding some words (lot 33). Yours, or one a project you are in cites. |
| `change_board` | `ChangeBoardCommand` | Applies changes at once, checked as a chat proposal is. Editors only. |
| `add_source` | `AddSourceCommand` (with reuse) | Adds a source, or finds the one already there. |
| `create_project` | `CreateProjectCommand` | A new project, blank or from a template. |
| `rename_project` | projects' `RenameProjectCommand` | A project's new title (lot 25). Editors only. |
| `add_image` | `AddImageCommand` | A picture on a capsule, from a file or a link (lot 25). Editors only. |
| `add_dataset` | `AddDatasetCommand` | A table into the library, from a file, a link or text (lot 25). |
| `read_layout` | `ReadLayoutQuery` | The project's document styles and page as they apply, with the text types and fonts (lot 26). Members only. |
| `set_layout` | `ChangeBoardCommand` (an `updateWriting` of the layout) | Changes a part of the styles or page, checked by core's `cleanLayoutPatch` (lot 26). Editors only. |
| `read_dataset` | `ReadDatasetQuery` | A table's columns, types, ranges and first rows (lot 25). |
| `make_chart` | `MakeChartCommand` | A chart on a capsule from a table, checked against it (lot 25). Editors only. |
| `read_piece` | `ReadPieceQuery` | The piece as Markdown, or one section, each block after its capsule's id, figures in words (lot 32), each with its number and how to refer to it, and the piece's checks at the end (lot 36). Members only. |
| `list_prompts` | writing's `ListPromptsQuery` | The built-in prompts, the person's and those shared with the project (lot 32). Members only. |
| `writing_brief` | `WritingBriefQuery` | A prompt filled for a block, a section or the piece, with how to give the answer back (lot 32). Members only. |
| `search_boards` | search's `SearchCapsulesQuery` | Capsules across the person's projects, with a link to each (lot 32). |
| `list_requests` | `ListRequestsQuery` | The requests waiting for an AI on capsules, in every project the person can edit (lot 31). |
| `finish_request` | `FinishRequestCommand` | Marks a request done, with the app's answer as a comment on the capsule (lot 31). Editors only. |
| `read_comments` | comments' `ListCommentsQuery` | A project's comments, open ones unless `resolved`, all or one capsule's (lot 31). Members only. |
| `add_comment` | comments' `AddCommentCommand` | A comment as the person, `via` the app (lot 31). Editors only. |
| `resolve_comment` | comments' `ResolveCommentCommand` | Resolves a comment, or opens it again (lot 31). Editors only. |

**Files from the conversation** (lot 25): `add_image` and `add_dataset` list their `file`
argument in the tool's `_meta["openai/fileParams"]`, so ChatGPT passes a file the person
gave it as `{ download_url, file_id, mime_type, file_name }`. Any app may give `fileUrl`, an
https link, instead; `add_dataset` also takes the table as `text`. Either way the server
fetches the link with common's `PublicFetch`
([`../common/fetch/public-fetch.ts`](../common/fetch/public-fetch.ts)).

## Commands and queries

- `GetAppUserQuery`: the person and app a token speaks for, or null when the app was
  disconnected, the account deleted, or (lot 7) the account suspended. Every request runs
  it, so a suspension cuts AI apps off at once.
- `ChangeBoardCommand`, `ReadBoardQuery`, `SearchLibraryQuery`: the tools above, on
  [ai](../ai/README.md)'s `AiBoardService`.
- `AddImageCommand` (lot 25): checks the board can be edited and has the capsule, then
  fetches, reads the type from the bytes (uploads' `sniffImage`), stores it with uploads'
  `UploadImageCommand`, and sets it through `ChangeBoardCommand`.
- `AddDatasetCommand` (lot 25): fetches or takes the text, reads the table with core's
  `readData` before storing anything, then adds a new source (never a reused one, whose
  file it would replace) with sources' `AddSourceCommand`. Answers the table as
  `describeTable` puts it.
- `ReadDatasetQuery`, `MakeChartCommand` (lot 25), on `DatasetReader`
  ([`dataset-reader.service.ts`](dataset-reader.service.ts)): a table of the person's
  library, or one the project cites when the person can open it. `MakeChartCommand` reads
  it with the chart's settings, runs its steps, checks it with core's `chartProblems`, and
  sets the chart and the citation through `ChangeBoardCommand`.
- `ChangeBoardCommand` (lot 30) also keeps each call that changed something as an
  `app_run` (its batch id, the changes in words, and core's `runShot`: what it touched,
  before and after), outside the transaction of the changes; a row that cannot be written
  is logged and only loses its undo. And it answers `warnings`: core's `changeWarnings` on
  the capsules the call touched.
- `UndoAppRunsCommand` (lot 30): claims the runs (undone, in one guarded `UPDATE`, so two
  undos at once do not both apply), then, newest first, core's `undoRun` against the board
  as it is: what each run changed and is still as it left it goes back, the rest is kept and
  counted. Applied as the person (`undo_<run>:<n>`); if that fails, the runs are released.
- `ForgetAppRunsCommand` (lot 30): `npm run purge` deletes runs older than
  `PURGE_AFTER_DAYS`, which then can no longer be undone.
- `ReadSourceQuery` (lot 33): the access of `DatasetReader` (yours, or cited by a project
  you can open, given its id); the owner's note only to the owner. Then the pages asked for
  (`"12"`, `"12-14"`, `"3, 7-8"`, 30 at most), else the first ones, up to 40,000
  characters, saying where it stopped; or, with `find`, the passages holding every word
  (sources' FTS5 index), by page. The tool first runs `ReadSourceTextCommand`, so a
  document stored before lot 33 is read when an app first asks for it.
- `SearchLibraryQuery` (lot 33) adds up to ten passages of the person's documents.
- `ReadBoardQuery` (lot 32) starts the outline with the piece's preset, language, citation
  style, words written and aimed at, and style notes.
- `ReadPieceQuery` (lot 32): core's `pieceMarkdown` with each block after
  `<!-- capsule <id> -->` and figures in words; a whole piece over 120,000 characters
  answers its sections and their words instead, to read by `topicId`.
- `WritingBriefQuery` (lot 32): the prompt resolved by writing's `WritingPromptsService`
  (a built-in id, the person's own, or one shared with the project), checked for where it
  runs, filled by core's `promptVariables` like the in-app AI's (`WriteAiCommand`), with the
  capsules and their ids, what the person adds (1,000 characters), and how to answer: the
  in-app AI's writing rules (`writeSystem`), saved with `change_board`. Nothing runs on the
  server. A brief over 120,000 characters is refused, to ask section by section.
- `ListRequestsQuery` (lot 31): the capsules marked waiting for an AI (`aiRequest`) in the
  live projects the person owns or edits, most recently changed first, each board in its
  order, with what was asked (`ask`); 100 at most, the rest counted.
- `FinishRequestCommand` (lot 31): the capsule must be waiting (`INVALID_REQUEST`
  otherwise). `ChangeBoardCommand` marks it `done` first (a run the person can undo,
  lot 30), so a request withdrawn meanwhile is refused with no answer left; then the answer
  goes in as a comment `via` the app. A comment refused then (over the quota, say) is said
  as a warning: the request is done, and the app leaves its answer with `add_comment`.
- `ListAppsQuery`: the apps a person connected, and the address to give a new one.
- `DisconnectAppCommand`: removes the app's consent and its tokens, in one transaction.

## Tables

| Entity | Table | Notes |
|---|---|---|
| `AppRunEntity` | `app_run` (lot 30) | One call of an app that changed a board: `id` is its batch id, `lines` the changes in words (JSON), `shot` core's `RunShot` (JSON), `undone_at` and `undone_by` once undone. Cascades from `project` and from the person the app acted as. Indexed by project and time, and by time for the purge. Not counted in the quota: it is undo data, kept 30 days. |

Better Auth's `mcp()`, `jwt()` and `cimd()` plugins add `oauthClient`,
`oauthConsent`, `oauthAccessToken`, `oauthRefreshToken`, `oauthResource`,
`oauthClientResource`, `oauthClientAssertion` and `jwks`; `npm run db:migrate` creates them
whether MCP is on or off. This module reads and deletes rows of `oauthConsent`,
`oauthClient`, `oauthAccessToken` and `oauthRefreshToken` as they are.

## Rules

- **On only where OAuth can work**: `APP_URL` on HTTPS, or `localhost` while developing,
  and `MCP` not `off` (`config.mcpUrl`). Off, neither `/api/mcp` nor `/.well-known` exists.
- **A token is for this server only.** Access tokens are JWTs signed with keys kept in
  `jwks`, bound to `<APP_URL>/api/mcp` (RFC 8707), valid one hour; refresh tokens 30 days.
  Only the authorization code and refresh grants exist: every token stands for a person.
- **Disconnecting takes effect at once.** Each request checks that the person still has
  the app connected; `DisconnectAppCommand` also deletes its refresh tokens.
- **The terms hold here too** (lot 12). On a server with terms, a request from an account
  that has not accepted the current version answers 403 with a JSON-RPC error saying where
  to accept them (accounts' `HasAcceptedTermsQuery`).
- **Changes count like the person's own.** `change_board` goes through board's
  `ApplyOpsCommand`, so the hourly write budget and the quota apply (lot 12, see
  [quota](../quota/README.md)).
- **Anyone may register an app** (dynamic registration, or a client metadata document
  fetched only from public addresses), but no app gets a token without the person's
  consent, given signed in on `/consent`, which names the app and where it sends them back.
  Registrations are limited per address (lot 12, see [auth](../auth/README.md)).
- **The app is credited.** Its changes go in the board's history as
  `appActor(clientId, name)`, with the person as `op_log.user_id`.
- **A link is fetched only from the public internet** (lot 25): https, to an address that
  is public when connecting (each redirect checked again, three at most), within
  `MAX_UPLOAD_MB` for pictures and `MAX_DOCUMENT_MB` for tables, in 20 s, sent as it is
  (not compressed), and 60 links an hour per account (`RATE_LIMITED`). A storage already
  full is refused before the download. A picture's type is read from its bytes, never
  taken from the sender, and a picture the capsule could not take (deleted meanwhile) is
  removed at once.
- **Where to see it** (lot 30): an answer about a project ends with its address in
  paperclip (`<APP_URL>/p/<id>`), the capsule's (`?capsule=<id>`) when it is about one;
  `read_board` gives it as a second block, so capsules read in full stay JSON.
- **Warnings, never refusals** (lot 30): `change_board`, `add_image`, `make_chart` and
  `set_layout` say what the changes leave inconsistent on the capsules they touched (core's
  `changeWarnings`: written with no text, a quote or study citing nothing, a picture or
  figure with nothing to show, a picture never uploaded, a chart without its table, a page
  without a source, left in the inbox); `read_board`'s outline marks the same as
  `warning: …`. The person asked for this rather than refusing "written" with no text: an
  import does not stop halfway.
- **The app on the board** (lot 30): every call about a project that works publishes
  `AppAtWorkEvent`, and its board shows the app for two minutes
  ([live-events](../live-events/README.md)).
- **Undo from the activity** (lot 30): what an app changed is put back from the project's
  activity, except what someone changed again since, for `PURGE_AFTER_DAYS`.
- **The app asks its person, not paperclip.** `change_board` applies at once, unlike a chat
  proposal: AI apps confirm a tool marked destructive with their person before calling it.

## Lot notes

- The whole module is lot 3. Not verified against Claude's or ChatGPT's own connectors: the
  tests run the OAuth flow and the MCP client SDK end to end.
- Left for later: read-only connections (scopes), browser-based MCP clients (CORS).
- Lot 30 added the links, the warnings, the app on the board and the undo of its calls.
- Lot 31 added requests (`list_requests`, `finish_request`) and comments for apps.
- Lot 35: `make_chart`'s format (`CHART_FORMAT`) lists the six new kinds and their roles.
- Lot 33 added `read_source` and the search inside documents.
- Lot 32 added the piece's settings in `read_board`, `read_piece`, the prompts as briefs
  and the search across projects. Claude shows MCP prompts to its people; the briefs are
  tools because ChatGPT does not, and the text would be the same.
- Lot 27: the connector's instructions and `change_board`'s guide say how a text writes a
  note (`^[…]`) and headings (`##`, `###`); `read_board`'s outline counts a capsule's notes.
- Lot 25 added renaming, pictures, tables and charts. Other documents from the conversation
  (a PDF into the library) are lot 21's; Claude sends no files to connectors, only links.
