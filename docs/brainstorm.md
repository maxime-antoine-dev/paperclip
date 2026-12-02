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

Build order: 10 in the middle of 2, then the rest of 2, then 3, then 8 (all done), then 4, 9. Lots 5, 6 and 7
are not ordered yet. "Leaves room for"
means the lot must not close the door on a later one. It does not mean building it.

| Lot | Needs | Leaves room for |
|---|---|---|
| 2 Sources | 1 | Lot 5: each source's visibility, stored now. Lot 8: datasets as sources of kind *statistics and datasets*, CSV and JSON files, and later versions of a source's file (lot 2 stores one). Lot 3: the kind guesses marked unsure. |
| 10 API and web app on CQRS | Lot 2's work so far committed, and nobody else editing the code | Every later lot, which is written in the new layout. |
| 3 AI | 10 | Lot 8: AI proposals as previewed changes credited to the AI, reused for chart settings. MCP tools that later lots add to. A job queue in SQLite for long runs. |
| 8 Data and charts | 2 and 10; 3 for its AI part | Lot 4: a chart is a block in redact mode. Lot 9: charts drawn from the chart format only, on the server as well. |
| 4 Writing | 10, and 8 so that charts flow in redact mode from the start | Lot 9: Markdown rendered with an allow list, and charts drawn on the server for exports. |
| 9 Publishing | 4 and 8; on the public server, lot 7's abuse tools | Lot 5: the *friends* audience. |
| 5 Working together | 2 for source visibility, 9 for sharing articles | |
| 6 Everyday comfort | | |
| 7 Public server | | Lot 9: abuse reports cover published pages. |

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

## Lot 4: Writing and drafting

The board is the plan, and this lot turns it into text. The text stays made of the
capsules: there is no separate document to keep in step with the board.

- **A "redacted" section on every capsule (you)**: each capsule stores its written text.
  The piece is the redacted text and images of all capsules, in board order, with topics
  as headings. That makes traceability structural: every paragraph belongs to a capsule.
- **Redact mode (you)**: a split view of the project.
  - **Left**: the capsules in one vertical list, in order, grouped by topic.
  - **Right**: the running text, one block per capsule. A block is a paragraph, or the
    image of a picture or figure capsule, so images and paragraphs flow together.
  - **Both sides are the same data.** Editing text on the right updates that capsule's
    redacted text. Moving a capsule on the left moves its text and images on the right.
    Dragging a block on the right moves its capsule.
  - **Blocks move whole.** The text on the right shows drag handles per block. You cannot
    move half a block: it is all or nothing.
  - **Capsules with no text yet show as empty blocks**, so the gaps in the piece are visible.
  - **A capsule becomes *written* by itself** once it has redacted text.
- **Block actions on hover (you)**: hovering a block shows its editing options. These
  include **split in two (you)**, which splits it into two blocks, and therefore two
  capsules. The new capsule copies the source, kind, status and topic of the first.
  Further candidates: rewrite with AI, mark written, open the capsule, merge
  with the next block.
- **Draft a section (you)**: draft the redacted text of a topic's capsules from their
  material and sources, with citations kept. Each block arrives as a suggestion to
  accept, edit or reject.
- **Full draft (you)**: draft every capsule of the piece from the structure, topic by
  topic, in order, with the same per-block review.
- A word count per topic and for the whole piece, with a target length.
- **Built-in prompts (you)**: a library for outlines, a section draft, an introduction,
  a conclusion, a shorter version, a change of tone, and a check that every claim has a source.
- **Custom prompts (you)**: write your own prompt with variables such as `{{topic}}`,
  `{{capsules}}`, `{{sources}}`, `{{style}}` and `{{length}}`. Keep it private or share
  it with a project.
- **Style guide per project**: voice, audience, language and citation style, fed to every prompt.
- **Versions**: earlier versions of each block's text, to compare and restore, AI drafts
  included.
- **Export** of the redact view to Markdown, Word and PDF, with a bibliography in the
  chosen style.
- **Presets, each with its own export mode (you)**: one preset per kind of writing. A
  preset sets the starting topics, the capsule kinds it leans on, and how the piece is
  exported. Examples:
  - **article**: Markdown or Word, with footnotes;
  - **investigation**: long form, with an annex of sources;
  - **thesis chapter**: numbered sections, an academic citation style and a bibliography;
  - **podcast episode**: a script with segments, timings and quotes to read out, plus
    show notes with links;
  - **grant proposal**: the required sections, with their word limits checked.

  The starting structures can ship at any time. The export modes need the export above.
- Two people typing in the same block at once need real co-editing of the text (a
  CRDT such as Yjs). The current sync keeps the last whole value. Until then, show who
  is editing a block.

### Charts in the writing (from lot 8)

- In redact mode, a chart capsule is a block like a picture. It flows between the
  paragraphs and stays interactive in the editor.
- Exports to Word and PDF get a still image of each chart, drawn on the server from the
  same settings (core's `drawChart` and ECharts' SVG renderer), with the source line under
  it. Markdown gets the image and a CSV file.

## Lot 5: Working together

- **Friends and their libraries (you)**: browse your friends' source libraries.
  - **Friendship is mutual**: one person sends a request and the other accepts.
  - The library is filtered to **your own sources by default**. A switch shows **all**,
    yours plus your friends', or **one friend's** only.
  - **A friend sees your sources, and nothing else of yours**: not your notes, and not
    your uploaded files. Sources are shared by default, except the ones where you ticked
    "Hide from friends". A friend sees one of your projects only when invited to it, the
    same as anyone else.
  - **Sharing your articles (you)**: you can share an article you wrote with your friends.
    A shared article is the **finished text of the project's redact mode**, read-only, and
    always shown as yours, with you as the author. It never becomes a source by itself:
    a friend who wants to cite it adds it to their library by hand, like any other source.
    It is the reading page of lot 9, with its audience set to *friends*.
  - A friend's source can be added to your own library, keeping a note of whose it was.
- Comments and @mentions on capsules and drafts, with a *commenter* role.
- Presence: see who is on the board and which capsule they have open.
- An activity feed per project, and email notifications that can be turned off.
- Editors may manage sharing, if the owner allows it.
- Ownership transfer.
- Live co-editing of drafts (Yjs), once lot 4 exists.

## Lot 6: Everyday comfort

- Undo and redo, keyboard shortcuts and a command palette.
- More views of the same board: list, table, and a timeline for *event* capsules.
- Tags, and search across all projects.
- Bulk edit: select several capsules and change their status or topic at once.
- Duplicate a project, and archive a project. Presets per kind of writing are in lot 4.
- Interface languages, starting with French.
- An accessibility pass: keyboard drag and drop, screen reader labels, contrast.
- A read-only public page for a finished board.

## Lot 7: The public server

paperclip is free: no plans, no billing. The public server runs on a machine the owner
already rents for other projects. AI runs on each person's own access, so the server's
only costs are disk space and email.

- **Deployment**: Docker Compose behind the server's existing reverse proxy, with a
  deployment guide in the README.
- **Protecting a shared server**: a storage quota per account, upload limits, limits on
  sign-ups, and a way to report and remove abuse. Free still needs limits, because the
  machine also runs other projects.
- **Email delivery** for invitations and sign-in links: an SMTP provider.
- **Terms of use and a privacy policy**, since strangers will create accounts. That
  includes GDPR export (it exists) and deletion (it exists).
- **An admin page**: users, storage, abuse reports.
- **Operations**: Content-Security-Policy, error reporting, uptime checks, and automated
  off-site backups.
- **A simple landing page** that explains paperclip and links to the code.
- **More than one server** (a shared event bus, Postgres as an option), only if one
  machine stops being enough.
- **A desktop app (Tauri)**, if the installed web app is not enough, for example to keep
  projects as local files.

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

## Lot 9: Publishing online

The goal is a public link to a finished piece, where the charts stay as interactive for
readers as they are in the app. It is one more way out of redact mode, alongside the
Word and PDF exports of lot 4.

- **Publish an article online (you)**: from redact mode, *Publish* makes a public page at
  a link you can share, such as `/a/k3f9x2-why-rents-rose`. Reading it needs no account.
- **The charts stay interactive (you)**: readers hover and tap, show and hide series,
  zoom and open the data table, as in the app.
- **A published page is a snapshot.** Publishing freezes the text, the chart settings and
  the data the charts need. Editing the project changes nothing online until you press
  *Republish*. Readers never see a half-written edit, and a quote from your article stays
  true. The link stays the same, and the page says when it was last updated.
- **Only what the charts draw goes public.** The page carries the columns and rows the
  charts use after their steps, not the uploaded file, which may hold columns you never
  meant to show. A "Let readers download the data" box per chart adds its CSV.
- **Who can read it**: one page, three audiences. *Friends* is lot 5's shared article
  and needs lot 5. *Anyone with the link* is the default. *Public* also lets search
  engines index the page. A page for friends or for anyone with the link asks search
  engines not to index it. One reading page means one page to build and to secure.
- **Citations**: footnotes and a list of sources at the end, in the project's citation
  style (lot 4), and a source line under every chart. A published article shows its
  readers every citation it uses, including sources marked "Hide from friends". paperclip
  lists those before you publish.
- **A page made for reading**: plain and fast, not the app. The text is in the HTML
  itself, so it reads without JavaScript, and search engines and link previews see it.
  Each chart shows a still image first and becomes interactive as it scrolls into view.
  The link preview uses the title, the opening lines and the first chart.
- **Unpublish**: the link answers that the page is gone (410). Publishing again brings back
  the same link.
- **Embed one chart**: each published chart gets a snippet to paste into a blog or a
  newsletter. Every response forbids framing today (`X-Frame-Options: DENY`), so embeds get
  their own route that allows it, and nothing else does.
- **Safe to show strangers**: no HTML from authors. Text is rendered from Markdown with
  an allow list, charts are drawn from the chart format only, and published pages get a
  strict Content-Security-Policy from the start. The app's own policy stays a lot 7
  follow-up.
- **What it needs**: lot 4, since the article is the redacted text. Charts need lot 8, but
  a piece without charts can publish without it. On the public server, lot 7's abuse
  reports and removal must work before strangers can publish, because a public page is
  the easiest thing to misuse on a free server. A self-hoster can turn publishing on
  earlier.
- Candidates for later:
  - **Charts that follow the text**: the chart stays in place while the paragraphs scroll
    past, and each paragraph sets what the chart shows: a highlighted series, a zoomed
    period. This is what interactive news pieces do. In paperclip it is cheap, because a
    paragraph is a capsule and a chart state is settings.
  - **Numbers linked to the chart**: hovering a figure in the text marks its point on the
    chart.
  - A view count with no cookies and no tracking, and an RSS feed of a person's published
    pieces.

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
  - **A published page is a snapshot** (lot 9). Edits go online only when you press
    *Republish*, and the link never changes.
  - **One reading page, three audiences** (lots 5 and 9): friends, anyone with the link,
    or public. Lot 5's shared article is this page with the audience set to friends.

## Open decisions

- **Name.** "paperclip" is a working name. Check trademarks and domains before launch.
