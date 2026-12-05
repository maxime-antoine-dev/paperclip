# Brainstorm

Every feature idea so far, grouped into **lots**. A lot is one shippable increment, one
pull request, and one row in [STATUS.md](../STATUS.md). Ideas marked **(you)** came
from the product owner, the others from the first brainstorm.

- **Order**: STATUS.md holds the build order. A lot keeps its number when the order
  changes, so the decisions below keep pointing at the right lot. Lots 8, 9 and 10 were
  added after the others and are built earlier than their numbers suggest.
- **Scope**: a lot's scope is what its row in STATUS.md names. The other ideas in its
  section are candidates. They join the lot only if the owner says so, and otherwise go
  on the lot's follow-up list.
- **Before any code**, the lot's boundary is written into STATUS.md, as lot 2's was.

## How the lots depend on each other

Build order: 10 in the middle of 2, then the rest of 2, then 3, then 8, then 4, then 9, then 5, then 6,
then 7, then 11, then 12, then 13, then 25, then 26, 27 and 28 (all done), then 29 to 35. "Leaves room for"
means the lot must not close the door on a later one. It does not mean building it.

| Lot | Needs | Leaves room for |
|---|---|---|
| 2 Sources | 1 | Lot 5: each source's visibility, stored now. Lot 8: datasets as sources of kind *statistics and datasets*, CSV and JSON files, and later versions of a source's file (lot 2 stores one). Lot 3: the kind guesses marked unsure. |
| 10 API and web app on CQRS | Lot 2's work so far committed, and nobody else editing the code | Every later lot, which is written in the new layout. |
| 3 AI | 10 | Lot 8: AI proposals as previewed changes credited to the AI, reused for chart settings. MCP tools that later lots add to. A job queue in SQLite for long runs. |
| 8 Data and charts | 2 and 10; 3 for its AI part | Lot 4: a chart is a block in redact mode. Lot 9: charts drawn from the chart format only (in the end, in the browser: see Decided). |
| 4 Writing | 10, and 8 so that charts flow in redact mode from the start | Lot 9: the piece as core's Markdown tree (no HTML node to allow) and `assemblePiece`, so a published page renders the same blocks and citations. |
| 9 Publishing | 4 and 8; on the public server, lot 7's abuse tools | Lot 5: the *friends* audience on the same page and snapshot. Lot 7: abuse reports and removal by the operator. Embeds and charts that follow the text: the snapshot keeps each chart's settings and table by block. |
| 5 Working together | 2 for source visibility, 9 for sharing articles | A commenter role and @mentions: comments keep their author and capsule. Email notifications: the activity is read from rows that keep who and when. Lot 7: presence and live events in a shared bus with several processes, quotas that follow a transferred project's `owner_id`, abuse limits for friend requests. Live co-editing: presence already says who is on which capsule. |
| 6 Everyday comfort | 4 for the piece's language, 9 for the published page's words | More interface languages: one dictionary file each, checked by the same test. Undo across tabs: inverses are plain operations, computed by core. A read-only public board: the list and table views render without editing. |
| 7 Public server | 9 for the pages it lets readers report, 5 for quotas that follow `owner_id` | More than one server: quotas, reports, suspensions and terms are rows, and the in-memory limits all go through one `RateLimiter`. An error-reporting service: every error goes through one logger. Emailing friend requests: the per-address mail limit is there. Per-account AI limits, should the server ever pay for AI. |
| 11 Design pass | 1 to 10 | Tailwind: the tokens carry its names, so its theme file can replace `tokens.css`. Lot 13: one `SidePanel`, one `Menu`, one `Mark` to fix for the keyboard and screen readers. |
| 26 Document styles | 4 (writing settings, exports), 11 (fonts and tokens) | Lot 28: the style sheet the preview paginates. More fonts: one entry each in the list. A style library shared between projects: a sheet is one object to copy. |
| 27 Footnotes and headings | 4 (the Markdown tree and its outputs) | Lot 28: notes placed at the foot of their page. |
| 28 Paged preview and PDF | 26 and 27 | A PDF made on the server, should one ever be needed without a browser. |
| 29 AI where it can be used | 3 (connections), 25 (AI apps as the main way) | Hiding the in-app AI entirely on a server that offers none: one hook decides. |
| 30 Trust in AI apps | 3 (the connector), 6 (undo), 5 (presence, activity) | Undoing an accepted chat proposal: the same table of what undoes a run. |
| 31 Requests and comments for AI apps | 3, 5 (comments) | Requests on a section; the in-app AI answering requests too. |
| 32 The writing brief for AI apps | 4 (prompts, the piece), 6 (search) | MCP prompts for apps that show them (Claude): the briefs are the same text. |
| 33 Sources' text | 2 (documents), 7 (limits) | OCR for scans; quotes checked against their page. |
| 35 More chart kinds | 8 (charts), 34 (figures) | Maps: a kind that needs map data, a lot of its own. |
| 34 Figure and paragraph display | 26, 28 | Wrapping text around a figure; a table's own style. |
| 12 Abuse limits | 7 | A shared limiter with more than one server: the budget and the cached usages are one service each. Paid storage, should it ever come: the quota reads one number per account. Lot 22's per-account fetch limits: `WriteBudget` is the shape of one. |

## Lot 1: Foundation (done)

Accounts, projects, the board, live sync, offline use, installable app, sharing by link
and email, JSON export and import of a project, import of the original `board.json`,
self-hosting with Docker. Details are in the [README](../README.md).

## Lot 2: Sources and documents (done)

One source library per account, across projects: citation fields, tags, a private note, a
"to check" note, at most one document, and **Hide from friends**, stored for lot 5. The
kind is guessed from the DOI, ISBN, link and file, and marked unsure when the guess is
weak, for lot 3. Capsules cite a source with a locator; people in the project see the
citation and open the document, not the owner's notes. Files and links dropped on a board
or a topic (or added with **Add documents**) become sources and capsules, reusing
duplicates. Past AI conversations come in through three prompts, a published format
([import-format.md](import-format.md)) and a preview; library files use the same preview.
Projects export with their sources (board format version 2). What was verified is in
[STATUS.md](../STATUS.md).

Left out, with reasons (all in STATUS.md): BibTeX, RIS and CSL-JSON (their own item, mapped
onto the JSON format), the document viewer with highlights (pdf.js needs the bundle split
first), the phone share target, web clipper and email in (each a new entry point), documents
inside exports (needs a zip format), fetching page titles for dropped links (needs
protection against requests to internal networks; lot 3 formats sources instead), and
changing sources offline.

## Lot 3: AI (done)

AI is optional and always runs on the person's own access, never the operator's. People
add an Anthropic, OpenAI or OpenRouter key in Settings (checked, sealed, never shown
again), or use the Ollama the operator offers with `OLLAMA_URL`. A chat beside each board
reads the board and your library and proposes changes as operations you apply or reject,
credited to the AI. **Fill in with AI** and **Fix with AI** turn a reference into citation
fields shown as a diff. paperclip is also an MCP connector at `/api/mcp`, behind OAuth
with a consent page, so Claude, ChatGPT and other AI apps can read boards, search the
library, add sources, create projects and change boards as the person, credited to the
app. How it works is in [docs/architecture.md](architecture.md#ai); what was verified is
in [STATUS.md](../STATUS.md).

**Sign in with Claude is not allowed**: Anthropic's terms keep Free, Pro and Max logins
for its own apps
([legal and compliance](https://code.claude.com/docs/en/legal-and-compliance.md)). Reports
since February 2026 of a partial reversal for agent tools were not confirmed by
Anthropic's own documentation, so paperclip does not depend on them. Claude subscribers
use the connector instead.

Left out, with reasons (all in STATUS.md): Sign in with ChatGPT (a web server needs
OpenAI's approval as a private client), the "ask AI" queue on capsules, summarising a
document, suggesting structure and the fact-check pass (long runs that want a job queue
and a cost estimate first), a cost estimate and turning AI off per project, formatting
many sources at once, Ollama at an address people choose, read-only connections for AI
apps, and browser-based MCP clients.

## Lot 4: Writing and drafting (done)

The board is the plan, and this lot turns it into text without a second document: each
capsule holds its written text (a small Markdown), and **Write**, beside **Board**, shows
the piece in board order, each topic but Unsorted a section and each capsule a block,
with its chart or picture between the paragraphs and its source cited after its last
words (a note, an author and year, or a number). Typing, splitting a block at the cursor,
dragging blocks across sections and **Move up** or **Move down** are ordinary board
changes, so they sync, work offline and keep their history; a capsule with text becomes
*written* by itself. Your AI runs built-in prompts or your own (variables, where it runs,
text or checks as its answer, private or shared with a project) on a block, a section or
the whole piece, section by section and stoppable, and every answer is a suggestion to
accept, edit or reject; the outline prompt goes to the chat. A project's writing settings
(preset, citation style, style, target length) are part of the board. Presets set a new
project's topics and how the piece exports: Word with real footnotes, PDF through a print
view, Markdown as a zip with its figures and their data, with references, an annex of
sources (investigation) or a script with timings and show notes (podcast). How it works
is in [docs/architecture.md](architecture.md#writing); what was verified is in
[STATUS.md](../STATUS.md).

Left out, with reasons (all in STATUS.md): versions of a block's text, two people typing
in one block (needs a CRDT and lot 5's presence), rich-text editing (the text is a
Markdown textarea), word limits per section for grants, the capsule kinds a preset leans
on, merging two blocks, several sources cited in one block, suggestions kept across a
reload, notes at the foot of a printed page, and charts drawn on the server (lot 9 kept
them in the browser).

## Lot 5: Working together (done)

Friends are mutual, after a request by address (which never says whether the address has
an account) or to someone you share a project with. Friends see each other's sources
except the ones marked *Hide from friends*, never notes or documents, and add one to their
own library in a click, which notes whose it was; the library's **Whose sources** switch
shows yours, all, or one friend's. Publishing has a third audience, *friends*: the same
page and snapshot as lot 9, only for the author's friends, signed in, naming the author,
listed on the Friends page, and possible with `PUBLISHING` off. Capsules (and redact
mode's blocks) have comments, with a count on the card, live: editors write and resolve,
viewers read. The board shows who else has it open and which capsule each one is on. A
project's **Activity** groups who did what, from the board's log, comments, members and
the publication. The owner can hand the project to a member. How it works is in
[docs/architecture.md](architecture.md#access); what was verified is in
[STATUS.md](../STATUS.md).

Left out, with reasons (all in STATUS.md): a commenter role, @mentions, email
notifications, emailing friend requests, editors managing sharing, and live co-editing of
drafts (Yjs).

## Lot 6: Everyday comfort (done)

Undo and redo of your own changes to a board (toolbar, Ctrl or ⌘+Z), made of ordinary
operations that core computes, so they sync and merge like any change. The same board as a
list by topic, a table sorted by any column, or a timeline of the capsules that have a
date (a year, a month or a day), with one search and one set of filters. Tags on
capsules, a tag filter, `#tag` in every search box, and a search page across all your
projects. The interface in English or French, every sentence checked by a test that
parses the app; a piece's own language (seven), used by its published page, its exports,
new charts and the AI, and a French project's starting topics. How it works is in
[docs/architecture.md](architecture.md#sync); what was verified is in
[STATUS.md](../STATUS.md).

Left out, with reasons (all in STATUS.md): a command palette, bulk edit, duplicating and
archiving projects, the accessibility pass, a read-only public board page, undo of what is
not a board change, the server's messages in French, the piece's own words in the five
other languages, and tags and dates in the import format.

## Lot 7: The public server (done)

What a free server open to strangers needs, on one machine the owner already rents: a
storage quota per account, a cap on accounts and limits on the mail sign-up sends, a
report link on every published page, an admin page to remove or restore pages and suspend
accounts, terms of use and a privacy policy (built in, in English and French, or the
operator's own) that everyone accepts, the app's Content-Security-Policy, the visitor's
address behind the owner's proxy, quiet and JSON logs with a readiness check, backups
that hard-link unchanged files, a purge of deleted projects, a landing page that links
to the source, and a deployment guide ([docs/deploy.md](deploy.md)). Publishing to
strangers is on by default now that the operator can answer for it. What was verified is
in [STATUS.md](../STATUS.md).

Left out, with reasons (all in STATUS.md): deploying it on the owner's server (needs the
go-ahead), more than one server and Postgres, a desktop app, an error-reporting service,
emailing friend requests, and per-account limits on what the server fetches.

## Lot 8: Data and charts (done)

A chart in paperclip is never a picture: it is data plus a description of how to draw it,
kept on a capsule and changeable at any time. The data is a library source whose document
is a CSV, TSV or JSON file (uploaded, picked, or pasted from a spreadsheet), and the
capsule cites it. The graph maker shows how the file was read and lets you correct it,
shapes the table in steps that never change the file (filter, sort, group, wide to long,
a computed column in a small formula language), offers the kinds the columns allow with
the reason for the others, and sets roles, titles, number formats by language, colours
from a palette made for colour blindness, and a highlight. Charts are interactive in the
capsule panel (tooltips, legend switches, zoom, the data, downloads as PNG, SVG and CSV)
and a still picture on the card. Your AI can suggest charts or change one as asked, seeing
a summary of the data, never the file. How it works is in
[docs/architecture.md](architecture.md#charts); what was verified is in
[STATUS.md](../STATUS.md).

Left out, with reasons (all in STATUS.md): notes on a chart, versions of a dataset, a
table typed by hand, AI that cleans a table or describes or checks a chart, charts from
the chat or an AI app, offline charts, Excel files, maps, joining two datasets, live data
from a URL, and two y axes (on purpose).

## Lot 9: Publishing online (done)

The owner of a project publishes its piece from redact mode at an address that never
changes, `/a/<id>-<slug>`, readable without an account, for *anyone with the link* (not
indexed) or *public*. It is a snapshot: the text, the citations, the pictures (copied)
and, for each chart, only the columns it draws after its steps, with a still picture. The
board changes nothing online until the owner publishes again, at the same address; the
dialog says when the board changed since and names the cited sources hidden from friends.
The page is HTML rendered by the server from core's Markdown tree, readable without
scripts, light or dark, with notes that link both ways and meta tags for link previews;
a small reader script turns each chart into the interactive one as it scrolls into view.
Published pages have a strict Content-Security-Policy. Unpublishing, or deleting the
project, makes the address answer 410. Publishing is off unless the operator sets
`PUBLISHING=on`. How it works is in [docs/architecture.md](architecture.md#publishing);
what was verified is in [STATUS.md](../STATUS.md).

Left out, with reasons (all in STATUS.md): embedding one chart elsewhere, letting readers
download a chart's data, charts that follow the text, numbers linked to the chart, a view
count, an RSS feed, the page's language, a byline, and copying pictures from other sites.

## Lot 10: An API and a web app, on CQRS (done)

paperclip became a NestJS API with commands and queries, TypeORM on SQLite and an
OpenAPI file, plus a React app typed from that file, with the board code they share in
`core/`. It is one repository with three npm workspaces, and Docker runs it as two
containers from one `docker-compose.yml`. Nobody using paperclip should notice a change.
Lot 2's work so far moved with it. How it works is in
[docs/architecture.md](architecture.md); what was verified is in
[STATUS.md](../STATUS.md).

Left out, with reasons: Tailwind (it changes the look, so it belongs to the design pass),
replacing Better Auth (it would change how people sign in), a job queue (nothing is slow
before lot 3, whose queue lives in SQLite), splitting the board document into rows (CQRS
does not need it under the 5 MB cap), rebuilding tables from events (only the board needs
a log, and it has one), and Postgres (lot 7, with several servers).

## Lot 11: The design pass (done)

paperclip took the look of the design system the owner made with Claude Design ("paper on
a desk"): its tokens (named like Tailwind v4's, but plain CSS), Instrument Sans and
Newsreader served with the app, its components, and the screens it drew: the header, the
board's toolbar, columns and cards, the capsule panel, Write mode, the library as a table,
and the phone layouts, in light and dark. A test keeps raw colours, undefined variables
and retired names out. What was verified is in [STATUS.md](../STATUS.md).

Left out, with reasons: Tailwind itself, Write mode's formatting buttons and its phone bar,
suggestions shown as a diff, the library's sort and paging, and a screen-by-screen pass on
pages the design did not draw (sign-in, Friends, Settings, Admin).

## The follow-ups, as lots (proposed)

The follow-up lists in STATUS.md, sorted into lots on 2026-12-02. Lots 12 and 13 come
before deploying on the owner's server; the others do not block it. Each item's reason is
in its follow-up list.

### Lot 12: Abuse limits (done)

Everything an account writes now counts and is bounded: an hourly write budget per account
(`WRITE_MB_PER_HOUR`, 429 `WRITE_LIMIT` with `Retry-After`), comments, AI chats and source
entries in the quota, changes refused past 110% of it, deleted projects counted until they
are removed for good (by the purge, or by their owner from Settings), an hourly limit on AI
apps registering themselves, the terms enforced by the API and the MCP route (403
`TERMS_NOT_ACCEPTED`), and the quota checked inside the transaction that stores. The board
keeps changes refused for these reasons and sends them again. What was verified is in
[STATUS.md](../STATUS.md).

Left out, with reasons: `MAX_USERS` made race-free (Better Auth inserts the user after our
hook), limits shared between processes, and per-account limits on server fetches (lot 22).

### Lot 13: Accessibility (done)

An audit with axe and the keyboard over every screen, and what it found fixed: a capsule
moved with Alt (Option) and the arrow keys or from its menu, a block's focus kept as it
moves, a name on every control (a card named by its title), focus back where it was when a
panel or dialog closes, menus, tabs and radio groups on the arrow keys, one announcer heard
under dialogs too (toasts, the save state, moves), headings and landmarks in order, and the
terms screen offering export and deletion. The interface now opens in English. A guard
test keeps nameless icon buttons out. What was verified is in [STATUS.md](../STATUS.md).

Left out, with reasons: the status as a custom chip menu (the native select already works
with every screen reader), and a keyboard drag for Write mode's outline (the blocks' move
buttons do it). No screen reader was driven: names and announcements were read from
Chrome's accessibility tree.

### Lot 25: AI apps bring files (done)

Asked once ChatGPT was connected, and built before lot 14: through the connector, an AI app
renames a project, puts a picture on a capsule, adds a table (CSV, TSV or JSON) to the
library and draws a chart from it. A file comes from the person's conversation (ChatGPT's
file inputs) or a link, fetched by the server from public addresses only; a table is read
before it is stored, and a chart checked against its table, the reason given when not.
What was verified is in [STATUS.md](../STATUS.md).

Left out, with reasons: other documents from the conversation (lot 21's library intake),
and files from Claude, which sends none to connectors.

### Lot 26: Document styles (done)

A style sheet per project, set in Write mode's **Layout** panel and by AI apps
(`read_layout`, `set_layout`): twelve text types, each with its font among twelve free
families, size, weight, slant, underline, colour, capitals, alignment and spacing; the page
(paper, margins, a title page, numbers from a chosen page, header, footer, contents). Kept
as what differs from the preset, changed by `updateWriting`. Write mode, the print view and
published pages show it; Word gets it as Word styles with the page, contents, numbers and
fonts embedded. What was verified is in [STATUS.md](../STATUS.md).

Left out, with reasons: the print view's page settings (lot 28 replaces it), numbers that
start several pages into the text in Word (Word paginates itself), non-Latin glyphs in Word
(Latin subsets embedded), and a style library shared between projects.

### Lot 27: Footnotes and headings in the text (done)

`^[…]` notes of the author's own, numbered with the citations in the order of the piece, and
`##`, `###` headings, in Write mode (a **Note** button), Word, Markdown, the print view and
published pages; AI apps and the chat know the syntax. What was verified is in
[STATUS.md](../STATUS.md).

Left out, with reasons: notes at the foot of their page in print (lot 28), and underlined
words inside a text (underlining is a style of a text type).

### Lot 28: A paged preview, and the PDF it prints (done)

A **Preview** in Write mode shows the piece as pages of the project's paper (Paged.js, MIT),
with its title page, contents and their page numbers, header, footer and numbers from the
chosen page, and notes at the foot of their page; the PDF is those pages printed. The CSP is
unchanged: Paged.js's CSS goes into constructed style sheets. What was verified is in
[STATUS.md](../STATUS.md).

Left out, with reasons: finer breaks around long figures, a PDF made on the server, and
Word's own pagination (decided).

### Lots 29 to 35: paperclip for AI apps first (done)

Asked on 2026-12-03, once ChatGPT was connected and used through the connector, which is
to be the main way to use AI with paperclip. Their boundaries, and what was verified, are
in [STATUS.md](../STATUS.md).

- **29, AI where it can be used**: the in-app AI only for people who connected one; AI
  apps first in Settings.
- **30, Trust in AI apps**: links back, warnings on inconsistent capsules, undoing an
  app's changes, the app shown on the board.
- **31, Requests and comments**: a request written on a capsule, answered by AI apps;
  comments for AI apps.
- **32, The writing brief**: the piece's settings, the prompts as briefs, the piece as
  Markdown, search across projects.
- **33, Sources' text**: documents read when stored, searched, and read by AI apps.
- **34, Figure and paragraph display**: figures' size, place, captions and numbering;
  indents and section breaks.
- **35, More chart kinds** (asked while 29 to 34 were built): a chronology, a treemap, a
  radar, a box plot, flows and a waterfall.

### Lot 36: The piece's structure (done)

Asked on 2026-12-05 after writing a real piece with an AI app: sections moved anywhere,
front matter, cross-references, captions, "Ibid.", a section's own title and hidden
heading, a section from a new page, connectors and a flow check, a figure kept with its
text or with the text around it, and a preview that follows changes. Boundary and checks
in [STATUS.md](../STATUS.md).

### Lot 14: Lighter builds

Routes loaded on demand (the main chunk is 254 KB gzipped), what the service worker
precaches, and a smaller API image (650 MB).

### Lot 15: TypeORM 1

TypeORM 1.1 and an `npm audit` pass; better-sqlite3 13 stays blocked until TypeORM
supports it.

### After deploying

Lot 16 account export (documents in a zip, friends and comments), 17 more piece languages,
18 email notifications, 19 roles (a commenter role, editors who share, comments of a
deleted account), 20 charts and pages (the chart follow-ups of lots 8 and 9), 21 library
intake (BibTeX and RIS, duplicates and tags in the import, the share target, dropping files
on the library page), 22 a safe fetch for links, 23 a queue for long AI runs, 24 the
server's messages in the interface's language.

## Decided

- **2026-12-01**:
  - The name is paperclip.
  - Stack: TypeScript and SQLite in one process.
  - The foundation ships first, as lot 1.
  - AI comes through people's own keys, Sign in with ChatGPT and an MCP connector.
- **2026-12-02**:
  - **Open source under AGPL-3.0-or-later, in a public repository.** Anyone can use,
    change and self-host it. Anyone who runs a modified copy as an online service must
    publish their changes.
  - **Lot order: sources (lot 2), then AI (lot 3).**
  - **100% free.** No pricing, no billing. The public server runs on the owner's rented
    server, and the owner provides no AI, so it costs nothing extra.
  - **Presets per kind of writing, each with its own export mode** (lot 4).
  - **Redact mode** (lot 4): splitting a block makes a second capsule, which copies the
    source, kind, status and topic. Capsules with no text show as empty blocks. A capsule
    becomes *written* by itself once it has text.
  - **Friends** (lot 5): friendship is mutual, with a request and an accept. Friends see
    your sources only, plus projects they are invited to. You can share your articles with
    friends, always shown as yours.
  - **Shared articles** (lot 5): only the finished text from redact mode. A friend can cite
    one only by adding it to their library by hand.
  - **Source visibility** (lots 2 and 5): sources are shared with friends by default, and
    a "Hide from friends" checkbox keeps one private.
  - **Data and charts (lot 8) and publishing online (lot 9)** join the plan. Lot 8 needs
    lot 2's file storage, and its AI part needs lot 3. Lot 9 needs lot 4's text, and on
    the public server it also waits for lot 7's abuse tools.
  - **Lot 10, in the middle of lot 2**: paperclip becomes an API and a web app, with CQRS
    on the API, modelled on the owner's homeflix music API and front. Lot 2's work so far
    moves into the new layout, and lot 2 finishes there. Then 3, 8, 4, 9.
  - **TypeORM on SQLite** (lot 10), as in homeflix, with its transaction serializer from
    the start.
  - **One repo** (lot 10), the usual shape for self-hosted open-source apps: `api/`,
    `web/` and `core/` as npm workspaces. Docker builds an `api` image and a `web` image,
    and one `docker-compose.yml` runs both.
  - **Lot 10, as built** (where it differs from the plan):
    - NestJS 12 rather than 11, the current release. The API is built by `tsc`, not `nest
      build`.
    - **TypeScript 6 everywhere**, not 7 or 5: `@nestjs/swagger` accepts 5 or 6, and
      typescript-eslint needs TypeScript's JavaScript API, which 7 does not have yet. The
      decorator settings Nest needs work with 6.
    - **The API is CommonJS** and loads `core/`'s ES-module build through `require`;
      Vite and Vitest read `core/`'s TypeScript sources.
    - **better-sqlite3 12**, not 13: TypeORM 0.3's peer range stops at 12.
    - **`newId` stays in `core/`**, the one function the determinism test allows to read
      the clock and randomness. Moving it out would have changed every caller for no gain.
    - **Removing an account's files is a command, not an event**: Better Auth awaits it
      before deleting the account, because the files must go before the rows.
    - **The API no longer serves the web app.** nginx does in Docker; without Docker, any
      web server in front of `web/dist`.
    - **The web app's API code is in `web/src/server/`**, not `web/src/api/`: Vite serves
      `src/` at the site root, so a folder named `api` is caught by the `/api` proxy.
  - **Lot 2, as built** (where it differs from the plan):
    - **Sources need a connection.** Board changes queue offline; adding or changing a
      source does not, since it may carry a file. The library itself opens offline from
      the copy on the device.
    - **The library is TanStack Query**, not its own store, like every other server state
      outside the board, and kept on the device per account.
    - **A capsule may cite your own sources, or ones its project already cites.** So a
      collaborator can cite the owner's source, but never sees the rest of that library.
    - **Replacing a document is undoable until the row is written**: the old file is
      renamed aside, and put back if the database write fails.
    - **Your own library export matches your sources by id**, so importing it back makes
      no copies, even of sources with no DOI, ISBN or link.
    - **The server sends its upload limits** in `/api/config`, so the app refuses a file
      that is too large before sending it.
  - **Lot 3, as built** (where it differs from the plan):
    - **The connector is at `/api/mcp`**, not `/mcp`, like everything the API serves; only
      the discovery documents under `/.well-known` needed a new proxy rule. It is on only
      when `APP_URL` is HTTPS (or `localhost`), since OAuth needs it, and `MCP=off` turns
      it off.
    - **An AI app's changes apply at once**, not as proposals: AI apps ask their person
      before a tool marked destructive, and the history credits the app by name. Chat
      proposals stay, since paperclip is the one asking there.
    - **Disconnecting an app deletes its tokens**, and every request checks the app is
      still connected: Better Auth's own consent removal leaves issued tokens working.
    - **Claude goes through Anthropic's beta messages API** with server-side fallbacks and
      streamed tool input, and **no thinking parameter**, so every Claude model a key can
      use works the same way.
    - **Viewers can chat** about a board, read only: their AI is never offered
      `propose_changes`.
    - **A topic named by its title is read as that topic.** Smaller local models write a
      topic's title where its id goes; the check maps an exact, unambiguous title.
    - **Connected apps are in Settings**, beside the AI keys, not on a separate account page.
    - **A chat answer runs inside its request**, one at a time per person and project. No
      job queue yet: nothing in this lot runs long.
  - **Chart library: Apache ECharts** (lot 8), after a spike against Vega-Lite. With only
    the parts paperclip draws, ECharts weighed 245 KB gzipped against 289 KB for Vega and
    Vega-Lite; both drew SVG on the server (107 ms and 76 ms for a test chart). ECharts has
    touch zoom, tooltips and legend switches built in and no expression language of its
    own, and the chart format in core never exposes either library.
  - **Lot 8, as built** (where it differs from the plan):
    - **A dataset is a cited library source, not a capsule attachment.** The board holds
      only the chart's settings; the file stays in the library, and people in the project
      read it the way they open any cited document.
    - **How a file is read is stored with each chart** (only what the person overrode),
      so two charts can read one file differently, and a guess that improves later
      changes no chart whose reading was set by hand.
    - **Everything runs in the browser.** The API stores settings and serves files; it
      never parses a dataset. Core's pipeline is deterministic so the server can draw the
      same chart later.
    - **The AI sees the table as read, before any step**, and its charts are fitted to
      the real table in the browser (steps that cannot run left out, roles picked again)
      and shown beside yours before you use one. Small local models often need that.
    - **Each chart has its own language** for numbers and dates until projects have one
      (lot 6).
  - **Lot 4, as built** (where it differs from the plan or settles it):
    - **Presets replace the templates.** The template a new project starts from is a
      preset, which also sets its citation style and export mode; the settings are part of
      the board (`board.writing`, the `updateWriting` operation), so they sync and travel in
      an export.
    - **The text is a small Markdown, parsed by core into a tree** that every output
      renders. There is no HTML node, so nothing an author writes becomes markup, and lot 9
      can render the same tree.
    - **Citations are per block**: a capsule's source is cited once, after its block's
      last words, and only when the block has words; a figure gets its source as a caption.
      Several sources in one block is a follow-up.
    - **Exports are built in the browser**: Word with the `docx` library, Markdown as a
      zip, PDF as the browser's print of a print view (notes at the end, since browsers do
      not place notes at the foot of a printed page). Charts are drawn again there, in the
      light theme. The server renders no documents and needs no headless browser; drawing
      charts on the server waits for lot 9's pages.
    - **The AI only suggests, and a whole piece runs one section at a time** from the
      browser, each a request that can be stopped. Suggestions live in the page until
      accepted or rejected; nothing waits in a job queue.
  - **A published page is a snapshot** (lot 9). Edits go online only when you press
    *Republish*, and the link never changes.
  - **Lot 9, as built** (where it differs from the plan or settles it):
    - **Still pictures are drawn in the browser, not on the server.** Link previews need a
      PNG, and drawing one on the server needs ECharts, fonts and a canvas there. The
      browser already draws the exports' pictures in the light theme, so it draws the
      stills the same way and sends them with the charts' tables. The server runs core's
      `drawChart` only for tables and big numbers, which are text.
    - **The server assembles the piece; the browser sends only the charts.** The text,
      citations and pictures come from the board and the library, so a modified client
      cannot publish something the board does not say. A chart's table is cut to the
      columns the chart draws on the server too, whatever the browser sent.
    - **The page is rendered on each visit from the stored snapshot**, not stored as HTML,
      so a fix to the page reaches every piece already published.
    - **Only the owner publishes**, since a page under their project speaks for them;
      members see whether it is published and where.
    - **Off by default** (`PUBLISHING=on`) until lot 7's abuse reports and removal exist;
      a self-hoster turns it on.
    - **Pictures from other sites are links, not images**: a reader's browser calls no
      other site, and the page's policy allows pictures from the site only.
    - **The reader is a second entry of the web app's build**, with stable names and no
      React. Style attributes are allowed on published pages (ECharts' tooltips use them);
      scripts stay strict.
    - **Unpublishing keeps the address.** The row stays without its snapshot and files, so
      publishing again brings the same address back.
    - **A publish names the board version its charts were drawn from**, and the server
      publishes only from that version, so the text and the charts never come from two
      different boards. The dialog waits for this device's changes to be saved.
    - **The previous version's files stay one publish longer**, for a reader who opened the
      page just before; older ones go.
    - **The audience is checked by the command, not the table**, so lot 5's friends
      audience needs no table rebuild.
  - **One reading page, three audiences** (lots 5 and 9): friends, anyone with the link,
    or public. Lot 5's shared article is this page with the audience set to friends.
  - **Lot 5, as built** (where it differs from the plan or settles it):
    - **Order after lot 9: 5, then 6, then 7.**
    - **A request by address matches an account only once the address is confirmed**
      (when the server sends email), and the answer is the same whether it has an account
      or not, so asking cannot be used to find out who uses paperclip. Asking needs a
      confirmed address too, since the person asked sees it. No email is sent for a
      request until lot 7's limits.
    - **Crossed requests are a friendship.** Asking someone who asked you first makes you
      friends at once.
    - **Publishing for friends needs no setting**: nothing reaches strangers. The project's
      members read it too, friends or not, since the app shows them where it is. A signed-out
      reader gets a page that asks them to sign in and brings them back; anyone else
      signed in gets the same 404 as an unknown address. Friends pages name their author;
      link and public pages still do not.
    - **Comments are rows, not board operations**: they are talk about the board, so they
      stay out of its log, history, exports and published pieces. Editors write them until
      a commenter role exists.
    - **Presence is in memory, per open stream**, and only signed-in people are shown.
    - **The activity has no table**: it is read from the board's log, comments, members and
      the publication, so it tells only what those rows keep.
    - **A project goes only to a member**, never to an address, and the old owner stays as
      an editor. The published piece and the project's images follow `owner_id`.

  - **Lot 6, as built** (where it differs from the plan or settles it):
    - **Undo is per tab, of your own changes, and made of operations.** Core's `inverseOf`
      computes them from the board before and after; undoing dispatches them like any
      change. No undo of someone else's change, and none across a reload. Typing in a field
      keeps the browser's own undo.
    - **The timeline shows any capsule with a date**, not only *event* capsules: a date is
      its own field, so a quote or a study can sit on it too.
    - **Search has no index**: the boards are read whole, as few and small as they are.
      `#tag` matches a tag by its start.
    - **The interface's key is its English sentence**, in `t()`, with a test that parses
      the app instead of a list of string ids; the language is per device and applies on
      reload.
    - **The piece has its own language**, apart from the interface's; a new project takes
      the interface's, and a French one starts with French topics. The server's messages
      stay English.

  - **Lot 7, as built** (where it differs from the plan or settles it):
    - **Publishing to strangers is on by default** (`PUBLISHING=off` turns it off): with
      reports and removal, the operator can answer for what the server shows.
    - **The quota counts what an account owns**, by `owner_id`, with no running total: a
      few `sum()` queries before anything new is stored, never on edits. Deleted projects
      do not count; the purge removes them after 30 days.
    - **A removed page stays removed until the operator restores it**: its owner cannot
      publish it again, and its snapshot is kept, so restoring brings the same page back.
      Suspending an account removes its pages; lifting the suspension does not restore
      them.
    - **Terms only when the operator names themselves** (`OPERATOR_NAME`, or their own
      `TERMS_URL`): a private install asks nothing. The built-in texts live in the web app
      as whole paragraphs per language, not `t()` sentences, and are a starting point,
      not legal advice. Acceptance is a row per version; the gate is the web app's.
    - **Backups are folders, made by a CLI the operator runs from cron**: SQLite's online
      backup, the three file folders and the secret, a manifest last; unchanged files are
      hard links to the previous backup. Off-site copies are the operator's tool
      (restic, rclone), not paperclip's. The API never backs up or purges on a timer.
    - **No error-reporting service**: errors are logged, as JSON lines on request, and
      `/api/health/ready` is the uptime check.
    - **The mail limits are per address as well as per visitor**: 3 emails an hour to one
      address per visitor asking, 20 in all, answered the same either way. A single cap
      per address (the first plan) let anyone keep a person from their own sign-in link.
    - **Admin needs a confirmed address, even without SMTP**: the operator signs in once
      with the link printed in the log. Otherwise whoever signed up first with the
      address would be admin.

- **2026-12-02 and 03, the design pass (lot 11)**:
  - **The design comes before the follow-ups, and both before deploying**: the owner's
    call, with the design system and screens they made in Claude Design as the reference.
  - **Tailwind stays out**: the tokens take its v4 names in plain CSS, so its theme file can
    replace `tokens.css` one day without a rename; no component moves to utility classes.
  - **The fonts are served by the app**, not by a font service: nothing reaches another
    site from a reader's browser, the published page's CSP stays `'self'`, and the service
    worker keeps them offline.
  - **The library is a table**: the kind is a filter and a column, no longer a sidebar
    and groups; the open source sits in a panel beside it, like a capsule on the board.
  - **A panel's Edit and Delete go in its menu**, and a capsule's status and topic change
    in place, in the panel's facts.
  - **The AI's colour is plum and never the accent**: its button, suggestions, passes and
    marks; "to check" is burnt orange with a flag.
  - **The follow-ups become lots 12 to 24**: abuse limits (12) and accessibility (13) before
    deploying; lighter builds (14) and TypeORM 1 (15) do not block it; 16 to 24 after.
- **2026-12-03, abuse limits (lot 12)**:
  - **Text counts in the quota**: comments and AI chats for the project's owner, source
    entries for the library's. Lot 7 left them out as small; with nothing else bounding
    them, they were what a script would fill.
  - **Changes to what exists are refused past 110% of the quota**, not at 100%: someone at
    their limit keeps writing while they free space, and the margin covers the minute-old
    usage the check reads.
  - **Deleted projects count until they are removed for good**, and their owner can
    remove them now from Settings: before, deleting freed the space at once, so the quota
    could be filled again and again until the purge.
  - **A write budget of 20 MB an hour per account**, in memory: far above what a person
    types, it bounds how fast a script reaches the quota.
  - **The terms hold on every route but those needed to read and accept them**, export
    one's data, and the pages anyone may open; a yes is cached, a no read again.
  - **`MAX_USERS` stays counted, then created**: Better Auth inserts the user itself, and
    going a few accounts over a cap is not abuse.

- **2026-12-03, accessibility (lot 13)**:
  - **The interface opens in English**, whatever the browser's language; French only when
    chosen in Settings, which no longer offers "Same as the browser" (the owner's
    decision).
  - **A card's title is its button**, inside a heading, and what the card shows around it
    is that button's description: a label over the whole card hid its text from screen
    readers. A click anywhere on the card still opens it, so the kind badge stays a drag
    handle on touch.
  - **Alt (Option on a Mac) and the arrow keys move a capsule**, up and down its topic or
    to the topic beside it at the same place, as the same `moveCapsule` a drag sends;
    plain arrows stay with the page.
  - **One announcer, repeated in each dialog**: a modal dialog hides the page's live
    region from screen readers, so `announce()` writes where it will be heard. Toasts are
    read through it rather than being a live region themselves.
  - **The status stays a native select**, not the design's chip with a menu.

- **2026-12-03, document layout (lots 26 to 28)**, the owner's choices:
  - **The preview is the PDF, exactly; Word is close.** The PDF is printed from the
    preview's pages. Word lays its pages out itself, so its line and page breaks may
    differ; making Word exact would mean converting on the server (LibreOffice on the
    VPS), too heavy for what it brings.
  - **About twelve font families**, chosen, free and served by paperclip, rather than a
    large catalogue to host and keep up.
  - **Published pages take the fonts, sizes and colours** of the style sheet, not the
    page settings, which mean nothing on the web.
  - **Word gets its fonts embedded**: the document shows as styled on any machine, for a
    few hundred kilobytes more.
- **2026-12-03, AI apps bring files (lot 25)**:
  - **A file reaches the server as a link it fetches**, never as bytes written into a
    tool's arguments, which an AI cannot do for a real file: ChatGPT's file inputs give a
    short-lived link, and any app may give a link on the web.
  - **The fetch is the first part of lot 22's**: https only, to public addresses only,
    checked on the address actually connected to, redirects included, within the upload
    and document limits.
  - **Nothing unreadable is stored, nothing undrawable is set**: a table is read before it
    lands in the library, a chart checked against its table, and the app told why, so it
    corrects itself rather than leaving a broken capsule.
  - **Pictures and tables only**: they have a place on a capsule; other documents wait for
    lot 21.
- **2026-12-03, paperclip for AI apps first (lots 29 to 35)**:
  - **AI apps are the main way**: the AI inside paperclip stays, on a person's own key,
    but shows only to someone who connected one; Settings puts AI apps first.
  - **A capsule written with no text is a warning, not a refusal** (asked of ChatGPT's
    import): the app is told after its change and puts it right in the same turn, and an
    import never stops halfway.
  - **An app's changes apply at once and are undone afterwards**, from the activity, by
    what each call touched before and after, rather than proposals to accept: AI apps
    already ask their person before a change. What someone changed again since is kept.
  - **The writing prompts reach apps as tools** (`writing_brief`), not MCP prompts:
    ChatGPT shows no MCP prompts, and the text an app gets is the same.
  - **Documents' text is read once, on the server, into SQLite's full-text index** (FTS5),
    not counted in the quota (the documents are), read in the background so storing a
    document stays as fast as before.
  - **Figure numbering, borders, first-line indents and section breaks are off by
    default**, in every preset, so no existing piece changes look when they arrive.
  - **New chart kinds draw in the browser like the others** (core builds the option,
    ECharts draws), so cards, exports, the preview and published pages need nothing of
    their own; the chronology and the waterfall are ECharts custom series.

- **2026-12-05** (lot 36):
  - Cross-references are written `{fig:<capsule id>}` and `{sec:<topic id>}` and read as
    text ("Figure 3"); the figure's word follows the layout's label. They resolve even when
    captions are unnumbered, and the checks say so.
  - A section with a hidden heading takes no number, and section references skip it.
  - "Ibid." only right after a note to the same source, with nothing between; otherwise a
    short form for a library source cited before, the full note for free text.
  - A connector is a note for the writer, never printed. The flow check is a heuristic
    (English and French linking words), said as such.
  - A figure's source line leaves links out; the notes and references keep them.
  - Text wraps only around a figure on a side, at most 70% wide; centred, it never wraps.

## Open decisions

- **Name.** "paperclip" is a working name. Check trademarks and domains before launch.
