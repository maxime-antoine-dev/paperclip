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

Build order: 10 in the middle of 2, then the rest of 2, then 3, 8, 4, 9. Lots 5, 6 and 7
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

## Lot 2: Sources and documents

The goal is that material comes in fast, with its source attached once and reused
everywhere.

- **Drag and drop documents (you)**: drop PDFs, images, Word files or links onto the
  board or onto a topic. Each one becomes a capsule, with the file stored as its source.
- **Source library across projects (you)**: one library per account. A source (book,
  article, study, web page, interview, dataset) has its citation fields: authors, title,
  year, publisher, DOI or URL, accessed date, pages. Capsules point to a source, with a
  locator such as a page or timestamp, instead of copying text into a free field.
- **A well-made library, sorted by kind automatically (you)**: sources are grouped by
  kind, with counts. Candidate kinds are scholarly article, news article, book, book
  chapter, report, statistics and datasets, web page, video, podcast and audio, interview,
  official document (law, ruling, standard), social media post, image or artwork, and
  thesis.
  - The kind is guessed on entry: a DOI means an article, an ISBN a book, a YouTube link
    a video, a known statistics site means statistics, and the file type helps too. Once
    AI is connected (lot 3), it settles the unclear cases. You can always change the kind.
  - The library also filters by year, by the projects that use a source, and by tag, and
    it has search.
  - A source's kind is not a capsule's kind. A capsule's kind (quote, event, figure...) says
    what the material is in the piece, and a source's kind says what the document is.
    Both stay.
  - Design the library for lot 5's friends from the start: each source gets a visibility
    now, so sharing later needs no data change. Every source is shared with your friends
    by default. A **"Hide from friends"** checkbox keeps one private (see lot 5).
- **Import from past AI conversations (you)**: paperclip shows a prompt to copy. You paste
  it into an old ChatGPT or Claude conversation, and it answers with a JSON file in
  paperclip's import format. You paste or drop that JSON into paperclip and get a
  **preview**. There you untick what you don't want, fix fields, choose where it goes
  (library only, or a project and topic) and see duplicates of sources you already have.
  Then you import.
  - This needs no AI connected to paperclip, so it works for everyone.
  - Prompt variants: sources only, sources with capsules, or a whole project structure.
  - A published, versioned import format, with forgiving parsing: code fences and text
    around the JSON are ignored, and errors name the item and field.
  - A chatbot can invent references from memory. The preview should flag sources with no
    link or identifier, and imported items should arrive marked "to check" by default.
  - The same preview screen also serves the ordinary JSON imports.
- **JSON export and import of sources and projects (you)**: export the whole library, a
  selection of sources, or a project with its sources, and import them back on any
  paperclip server. Project export already exists. Add the library, and a format version
  so old files still import.
- **Standard citation formats**: import and export BibTeX, RIS and CSL-JSON, so Zotero,
  Mendeley and reference managers work both ways.
- **Duplicate detection**: the same DOI, ISBN or URL is recognised as the same source.
- **A document viewer**: read a PDF inside paperclip and turn a highlight into a quote
  capsule that keeps its page number.
- **Phone share target**: on a phone, "Share → paperclip" sends a link, text or photo to
  a project's inbox. This is the PWA `share_target`, so no app store is needed.
- **Web clipper**: a browser extension. Select text on any page and send it as a quote
  capsule, with the source filled in from the page.
- **Email in**: each project gets an address, and anything forwarded to it lands in the inbox.

## Lot 3: AI

AI is optional and always runs on the user's own access, never the operator's. The
operator of a paperclip server pays nothing for it, and self-hosters stay in control.

### How people connect their AI

| Way | Who it suits | Status |
|---|---|---|
| **Own API key**: Anthropic, OpenAI, OpenRouter | Anyone, on any server | Allowed by every provider. Keys are encrypted at rest and never sent to the browser after they are saved. |
| **Local model** through Ollama | Self-hosters, private data | Allowed. Free. Quality depends on the model. |
| **Sign in with ChatGPT** | ChatGPT Plus and Pro subscribers | OpenAI offers an OAuth flow that lets eligible Plus and Pro users spend their ChatGPT plan inside participating apps, with a separate registration path for open-source apps and per-app weekly caps. A hosted service needs OpenAI's approval. Verify the current terms before building. |
| **paperclip as a connector (MCP)** | Claude and ChatGPT subscribers | paperclip exposes a remote MCP server with OAuth. People add it in Claude or ChatGPT and work on their boards from there, on their own subscription. Allowed on both sides. In ChatGPT it goes through developer mode. OpenAI's docs and help centre disagree on whether Plus accounts get developer mode, so check that before promising it. |
| **Sign in with Claude** | n/a | **Not allowed.** Anthropic's terms say Free, Pro and Max logins are for Anthropic's own apps, and developers may not offer Claude.ai login in their apps or route requests through those plans. |

Coverage since February 2026 reports a partial reversal for agent tools, with conditions.
It has not been checked against Anthropic's own documentation, which still states the
rule above. paperclip should not depend on it.

Sources:
[Claude Code legal and compliance](https://code.claude.com/docs/en/legal-and-compliance.md) ·
[The Register, 2026-02-20](https://www.theregister.com/2026/02/20/anthropic_clarifies_ban_third_party_claude_access) ·
[VentureBeat on the reversal](https://venturebeat.com/ai/anthropic-reinstates-openclaw-and-third-party-agent-usage-on-claude-subscriptions-with-a-catch/) ·
[Sign in with ChatGPT quickstart](https://developers.openai.com/siwc/quickstart) ·
[Sign in with ChatGPT for open-source apps](https://developers.openai.com/siwc/token-sharing-open-source/sign-in) ·
[WorkOS on the plan usage scope](https://workos.com/blog/sign-in-with-chatgpt-plan-usage-scope) ·
[ChatGPT developer mode](https://developers.openai.com/api/docs/guides/developer-mode.md) ·
[OpenAI help: developer mode and MCP connectors](https://help.openai.com/en/articles/12584461-developer-mode-apps-and-full-mcp-connectors-in-chatgpt)

### What the AI does

- **Chat inside the project (you)**: a side panel that knows the board, its topics,
  capsules and sources. It answers questions ("what do I have on X?", "what is missing
  for the conclusion?") and proposes changes as operations that you accept or reject.
  Accepted changes appear in history as made by the AI.
- **Format this source (you)**: one button that turns a pasted reference or a bare URL
  into clean citation fields, shown as a diff to accept.
- **The "ask AI" queue**: capsules already carry an AI request field from the original
  board. Run the queue: check a fact, find the original source of a quote, tighten a
  summary. Each result comes back as a suggestion on the capsule.
- **Summarise a document** dropped in lot 2, and pull out quote capsules with page numbers.
- **Suggest structure**: propose topics from the inbox, or where a capsule belongs.
- **Fact-check pass** over the capsules marked "to check".
- **Cost and privacy**: show what is sent and roughly what it costs before a big run. Each
  project can turn AI off.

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

## Lot 8: Data and charts

The goal is that a chart in paperclip is never a picture. It is data plus a description
of how to draw it. You can change it at any time, and it stays interactive wherever it is
shown.

If it is too big for one pull request, the cut is: the data, the table steps, the graph
maker and interactive charts first, then AI help and notes on the chart.

### Graph capsules and their data

- **Graph capsules (you)**: a capsule of kind *Own graph or table* (`figure`) holds a
  chart where other capsules hold an image. *Graph or data by others* (`external`) can
  hold one too, to remake someone else's chart from their published data. The existing
  kinds already cover this, so no new kind is needed. On the board, the card shows a small
  still picture of the chart. The chart becomes interactive when the capsule is opened, so
  a board with fifty charts stays fast.
- **Upload the source data (you)**: a CSV or JSON file. You can also paste a table copied
  from a spreadsheet, or type a small table by hand. Writers often have six numbers from a
  PDF report and no file at all.
- **The data is a source.** A dataset goes into the library (lot 2) as a source of kind
  *statistics and datasets*, with its citation: publisher, year, URL. The chart's caption
  cites it automatically ("Source: INSEE, 2025"). One dataset can feed several charts.
- **The data stays out of the board.** The file is stored like any other upload, and the
  board holds only the chart's settings (a few KB) and the dataset's id. A 50,000-row CSV
  inside the board would break the 5 MB cap and fill the op log. Changing a chart is an
  ordinary op on the capsule, so it syncs, works offline and has history like any other
  change.
- **The same numbers everywhere.** French exports use `;` between fields and a decimal
  comma (`1 234,5`). Dates arrive as `02/12/2026` or `2026-12-02`. paperclip guesses the
  separator, the decimal mark, the header row, the encoding and each column's type
  (number, date, category, text). It shows what it guessed and you can correct it. These
  settings are stored with the dataset. The parser lives in the shared board package
  (`core/` after lot 10) and ignores the machine's locale, like `applyOp`, so the
  browser, the server and a published page all read the same numbers.
- **JSON shapes**: a list of records, `{columns, rows}`, or an object of lists. If a file
  holds several lists, you pick one. Nested fields flatten to `a.b`.
- **Replace the data**: upload a new version, such as next year's figures. The chart keeps
  every setting whose column still exists, matched by name, and points out the ones that
  broke. Earlier versions are kept, so a chart published last year still shows last
  year's data. Lot 2 stores one document per source, and lot 8 adds the versions.

### Shaping the table

- **Manipulate the table (you)**: a grid that shows the data, beside an ordered list of
  steps applied to it. The uploaded file is never changed. The steps are stored with the
  chart and re-run every time, so the raw data is always one click away and any step can
  be removed.
- The steps:
  - keep, hide or rename columns, and change a column's type;
  - filter rows (France only, after 2010), sort, keep the top N;
  - replace a value: "Fance" becomes "France", "n/a" becomes empty. It is a rule rather
    than an edit to one cell, so it still applies to the next version of the file;
  - group and summarise by a column: sum, mean, median, count, minimum, maximum;
  - **wide to long, and back**: a table with one column per year becomes rows of year and
    value, which most charts need. People get stuck on this step, so the graph maker
    offers it when it sees it would help;
  - a computed column from a short formula: share of the total, change from the previous
    row, `a / b * 100`. The formulas use a small language of paperclip's own, not
    JavaScript, so they are safe to run on the server and on a public page, and give the
    same result everywhere.

### The graph maker

- **Only the kinds that fit (you)**: you choose a kind among the ones the columns allow.
  The others are greyed out with the reason ("a line needs a date or number column for
  the x axis").

  | Kind | Needs | Good for |
  |---|---|---|
  | Line | x: a date or number; y: one or more numbers; series: a category, optional | change over time |
  | Area, stacked area | the same as a line | a total and its parts over time |
  | Column or bar, grouped or stacked | a category and a number; series optional | comparing amounts; bars suit long labels and rankings |
  | Scatter, bubble | two numbers; colour by a category and size by a number, optional | how two measures relate |
  | Pie or donut | one category and one number | parts of a whole, with a warning above 6 parts |
  | Histogram | one number | how values spread |
  | Heatmap | two categories and a number | patterns across two dimensions, such as month by year |
  | Table | anything | exact values, sortable and searchable |
  | Big number | one number, and a comparison if wanted | one key figure and its change |

- **Which column does what (you)**: you then assign columns to roles: x axis, y axis (one
  column or several), series and colour, size, label, and extra fields shown on hover.
  When several rows fall on the same point, you choose how to combine them: sum, mean or
  count.
- A preview redraws on every change.
- **Edit the colours (you)**:
  - The default palette is a set of chart tokens in `tokens.css` (`--chart-1` to
    `--chart-8`), in a light and a dark version, checked for colour blindness. A design
    pass swaps them like any other token.
  - You can set a colour per series, or per value of a category. A colour belongs to the
    value, not to its position, so the Greens stay green when other parties are filtered
    out.
  - A palette colour follows the theme. A colour you pick is kept as it is in both themes.
    paperclip warns when two colours are too close to tell apart, or when a label on a
    colour would be hard to read.
  - **Highlight**: one series in colour and the rest grey, in one click.
  - Sequential and diverging palettes for heatmaps.
- The rest of the settings: title, subtitle, axis titles, number format (percent,
  currency, unit, decimals), axis range, log scale, legend position and sort order.
  Numbers are written the way the piece's language writes them, so French gets
  `1 234,5 %`. Bars always start at zero.
- **Notes on the chart**: a line at a value ("2% target"), a label on one point, a shaded
  period ("lockdown").
- **Change it any time (you)**: a chart is its settings, so nothing is ever baked into an
  image. Every change is in the capsule's history.

### Interactive in the app (you)

- Hover or tap a point to see its values and the extra fields.
- Click a legend entry to hide or show a series.
- Zoom and pan along a time axis.
- A "See the data" switch under every chart shows the table behind it. Screen readers
  get the same table.
- Download a chart as PNG or SVG, and its data as CSV.

### AI can do it for you (you)

This part needs lot 3. The AI writes chart settings, never code. Its settings are
checked like a person's, and arrive as a preview to accept or reject.

- **Make a chart**: from the column names, their types, a few sample rows and simple
  statistics, the AI proposes two or three charts that suit the data, each with a
  one-line reason.
- **Ask in words**: "stacked bars, highlight France, from 2010, in euros" becomes a
  change to the settings, shown before and after.
- **Clean the table**: it proposes steps such as wide to long, reading dates, or merging
  two spellings of one name.
- **Describe the chart**: the alternative text, and one sentence saying what the chart
  shows, for screen readers and for the redacted text.
- **Check the chart**: a bar axis that does not start at zero, a pie with twelve parts,
  two lines on two axes that suggest a link that is not there.
- **What is sent**: the column summary and a sample, not the whole file. Sending the whole
  file is a choice, shown with its size and rough cost, like any big run in lot 3.
- **From Claude or ChatGPT**: the MCP connector of lot 3 gets `create_chart` and
  `update_chart`.

### Charts in the writing

Lot 4 comes after lot 8 and builds this part.

- In redact mode, a chart capsule is a block like a picture. It flows between the
  paragraphs and stays interactive in the editor.
- Exports to Word and PDF (lot 4) get a still image of each chart, drawn on the server
  from the same settings, with the source line under it. Markdown gets the image and a CSV
  file.

### How it is built

- **paperclip owns a small chart format**: a versioned JSON object holding the kind, the
  columns and their roles, the steps, the colours and the labels. The graph maker, the AI,
  imports and published pages all read and write this format. One function turns it into
  what the drawing library expects.
  - The library can be replaced without touching a stored chart.
  - Nothing from outside reaches the library unchecked. Vega-Lite specs, for example, can
    load data from any URL and run expressions, and chart libraries often show labels as
    HTML in tooltips. A raw spec or label pasted in, imported or written by an AI is not
    safe to show on a public page.
- **Picking the library**: a short spike before the lot, comparing Vega-Lite and Apache
  ECharts. Both have interactivity built in, both can draw an SVG on the server, and both
  licences work with the AGPL. The spike checks tooltips, legend switches and zoom on a
  touch screen, the theme tokens, server-side drawing, and the added weight. None of this
  has been measured yet.
- **The library loads only when a chart is on screen.** The app is one 139 KB bundle
  today, and the lot 1 follow-ups put off splitting it until something heavy arrives. A
  chart library is heavy.
- **Limits** go in `LIMITS`: file size, rows, columns, and points drawn. Past a few
  thousand points, the chart groups or samples them and says so.
- CSV and JSON files are served as downloads with `nosniff`, so a browser never runs them
  as a page.

### Left out of lot 8, with reasons

- **Excel files**: common, but reading `.xlsx` brings a large library. Saving as CSV from
  Excel covers it until people ask.
- **Maps**: they need country and region shapes, with their own licences and weight. A
  lot of their own, if wanted.
- **Joining two datasets**: useful, but it doubles what the steps have to handle.
  "Group and summarise" and "wide to long" come first.
- **Live data from a URL or a Google Sheet**: the server would fetch addresses that users
  choose, which is a security risk, and a published chart could change under its readers.
  Only if someone needs it.
- **Two y axes**: not offered on purpose. They make almost any two lines look related.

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

## Lot 10: An API and a web app, on CQRS

The goal is that paperclip becomes a backend API and a separate web app, with CQRS on
the API, built the way the owner's homeflix music API and front are. It is a refactor:
nobody using paperclip should notice anything. It runs in the middle of lot 2: lot 2's
work so far moves into the new layout, and lot 2 finishes there. Every later lot is
written once, in the new shape.

### Why now

- Lots 3, 8, 4 and 9 add AI runs, datasets, drafting and public pages. Each one is
  easier to keep apart as its own module, with its own commands and queries, than as
  more routes in `app.ts` and more SQL in `store.ts`.
- Before lot 2 ends and lot 3 starts, the move covers less than two lots of code
  instead of seven.
- The design already leans this way. Every change to a board is an `Op` written to a
  log, and `project.state` is built from that log. That is a CQRS write side with a read
  model. The refactor applies the same split everywhere else.

### The API

- NestJS 11 with `@nestjs/cqrs`, TypeScript strict, and SQLite through better-sqlite3
  and TypeORM 0.3, like homeflix. NestJS needs decorators, which Node's type stripping
  does not run, so the API gets a build step (`nest build`). The no-build rule goes.
- One folder per domain module. Every write is a command and every read is a query, in
  `<module>/commands/<action>/` and `<module>/queries/<action>/`.
- **Controllers only dispatch.** A controller never calls a service. ESLint's
  `no-restricted-imports` enforces it, and a guardrail test fails on an inline disable.
- Modules, from what exists after lot 2: `auth`, `accounts` (export, deletion),
  `projects`, `board` (ops, the op log, live events), `sharing` (links, invitations,
  members), `uploads`, `sources` (the library), `exchange` (JSON import and export) and
  `health`. Lot 2's final code decides the exact list.
- **The board keeps its op log.** `POST /api/projects/:id/ops` becomes an
  `ApplyOpsCommand`. Its handler does what `store.applyOps` does today, in one
  transaction, then publishes an `OpsApplied` event, which the live events (SSE) listen
  to. The board, the log since a version and the project list are queries.
- **Side effects are events.** Deleting a project or an account removes its files in an
  event handler, not inside the command.
- **TypeORM with homeflix's lessons from the start**:
  - every transaction goes through a serializer, and a guardrail test fails on any other
    way to open one. On SQLite, TypeORM gives every transaction the same connection, and
    homeflix lost writes before it had one;
  - a transaction body awaits the database and nothing else;
  - correctness that must survive a race lives in the SQL: a guarded `UPDATE ... WHERE`
    or a unique index. The op log keeps its unique `(project_id, version)` and op id.
- **Existing databases keep working.** The first TypeORM migration is a baseline that
  matches the tables the numbered migrations built. On a database that already has them,
  it records itself as done and changes nothing, so a lot 1 or lot 2 database needs no
  data move. Migrations stay a command (`npm run db:migrate`) and never run on boot.
- **Better Auth stays.** Accounts, sessions, sign-in links, email verification and
  GitHub and Google sign-in already work. It is mounted under `/api/auth` inside the
  Nest app and keeps its own migrator. Replacing it with homeflix's own accounts would
  change how people sign in, which a refactor must not do.
- **DTOs and OpenAPI**: inputs are `class-validator` DTOs, responses are DTO classes, and
  Swagger describes every route. The OpenAPI file and its generated types are committed
  (`openapi:export`), and a check fails when they are stale (`openapi:check`). Errors a
  client acts on carry a stable `code`, listed in `docs/API.md`.
- **The same routes.** Paths, payloads and status codes do not change, so the web app
  keeps working while it moves, and the existing API tests prove nothing changed.
- **No job queue yet.** Nothing is slow until lot 3's AI runs. The queue comes with lot
  3 and lives in SQLite, as homeflix's does, not Redis, so a self-hoster still runs one
  API process and one database file.

### The board code both sides share

- `applyOp`, the model and the importer must behave the same in the browser and on the
  API. They move into a small package with no I/O, used by both: `core/`, today's
  `src/shared`.
- It stays deterministic. A guardrail test fails on `Date.now`, `new Date()`,
  `Math.random` and `localeCompare` inside it. `newId` uses the clock and randomness on
  purpose, so it moves out of `core/`.

### The web app

- Vite, React 19, React Router and the installable app, as today.
- **It talks to the API only over HTTP**, through one client typed from the API's
  OpenAPI file with `openapi-typescript`, as homeflix's front does. No hand-written copies
  of API types.
- **Reads are queries and writes are mutations**: TanStack Query for everything outside
  the board, such as projects, members, sharing, the library and settings.
- **The board keeps its own sync engine** (`ProjectSync`): optimistic ops, a pending
  queue, offline storage and live events. It already works as a command queue with a read
  model, and a request cache does not fit it.
- **The look does not change.** The tokens in `tokens.css` stay. Homeflix uses Tailwind.
  Moving to it would be a design-pass decision, not part of a refactor.

### Layout, running and deploying

- **One repo**, with three npm workspaces: `api/` (the NestJS API), `web/` (the React
  app) and `core/` (the shared board code). A clone and `npm install` give a contributor
  everything, and an op change is one pull request.
- `npm run dev` still starts everything: the API on 8787 and the web app on 5173, with
  Vite passing `/api` to the API, so the browser sees one origin. Session cookies and the
  same-origin check on writes depend on that.
- **Docker**: two images built from the one repo, `api` and `web`. The web image is the
  built app behind a small web server that also passes `/api` to the API, as homeflix's
  front does with nginx. One `docker-compose.yml` runs both, with the database and uploads
  in a volume, so a self-hoster still starts a whole server with `docker compose up`.

### Tooling for later lots

- Claude commands to add a module, a command and a query, adapted from homeflix's, so a
  later lot adds a use case the same way every time.
- `.claude/contract.json` gets the new verify commands and homeflix's coupled rules: a
  route or DTO change requires `docs/API.md` and the OpenAPI file, and an entity change
  requires a migration.
- A README per module, which becomes the authority for that module.
  `docs/architecture.md` is rewritten for the new layout. CLAUDE.md loses the no-build
  rule and "SQL lives in `store.ts`", and gains "controllers only dispatch" and the
  transaction rules.

### Before it starts

- Lot 2's work so far is committed, and nobody else edits the code until lot 10 is
  merged. The refactor moves every file, so a parallel branch would conflict everywhere.
- **A spike settles the unknowns**, on a throwaway branch that is never merged. Its
  findings go into STATUS.md as verified or not verified:
  - **TypeScript 7**: the repo uses it, and Nest needs `experimentalDecorators` and
    `emitDecoratorMetadata`. Check that TypeScript 7 emits them. If not, pin the API to
    TypeScript 5, as homeflix does, or build it with SWC.
  - **ES modules**: the repo is ESM with `.ts` imports, and Nest projects are usually
    CommonJS. `core/` must load in Vite, in the Nest build and in Vitest.
  - **Better Auth inside Nest**: the same cookies, sign-in links and GitHub and Google
    callbacks.
  - **The TypeORM baseline** on a copy of a real lot 2 database: it records itself as done
    and changes nothing.
  - **Live events** through Nest's `@Sse`, with the same reconnect behaviour.

### Order of work

1. **Tests over real HTTP first.** The API tests call Hono's in-memory `app.request()` and
   import server internals, so they would stop working when Hono goes. Moved to `fetch`
   against a server on a random port, the same file runs against the old server and the
   new one with its assertions unchanged. That is the safety net, and it lands before
   anything moves. A test that has to change later is a behaviour change, and the pull
   request says why.
2. **Workspaces and `core/`**: move the shared code and set up `api/`, `web/` and `core/`.
   The app still runs on the old server.
3. **The API, module by module**, behind the same routes: health, auth, projects, board,
   sharing, uploads, sources, exchange, accounts. The tests stay green after each one.
4. **Remove the old server** once every route is served by Nest.
5. **The web app** moves to `web/`, with the typed client and TanStack Query.
6. **Docker**: the two images and the compose file.
7. **Docs**: module READMEs, `docs/API.md`, `docs/architecture.md`, README and CLAUDE.md.

If it is too big for one pull request, the cut is after step 4: the API first, then the
web app and Docker.

Done means: the checks pass; the original 100-capsule board still imports with no
warnings; a lot 2 database opens and syncs; two tabs sync live; offline edits sync on
reconnect; and `docker compose up` runs a working server.

### Left out of lot 10, with reasons

- **Tailwind**: it changes the look, so it belongs to the design pass.
- **Replacing Better Auth**: it would change how people sign in.
- **A job queue**: nothing is slow before lot 3.
- **Splitting the board document into rows**: CQRS does not need it, and the board stays
  one JSON document under its 5 MB cap. Only if large projects need it.
- **Rebuilding every table from events**: only the board needs a log, and it has one.
- **Postgres**: lot 7, and only with several servers.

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
  - **A published page is a snapshot** (lot 9). Edits go online only when you press
    *Republish*, and the link never changes.
  - **One reading page, three audiences** (lots 5 and 9): friends, anyone with the link,
    or public. Lot 5's shared article is this page with the audience set to friends.

## Open decisions

- **Name.** "paperclip" is a working name. Check trademarks and domains before launch.
- **Chart library**: Vega-Lite or Apache ECharts, after the spike in lot 8.
