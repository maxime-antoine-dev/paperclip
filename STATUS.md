# Status

| Lot | Scope | State |
|---|---|---|
| 1 | Foundation: accounts, projects, board, live sync, offline, PWA, sharing, import and export, Docker | **Done**, not yet deployed anywhere |
| 2 | Sources and documents: drag and drop, source library sorted by kind, import from past AI conversations with a preview, JSON export and import of sources | **Done**, not yet deployed anywhere |
| 3 | AI: own keys, Ollama, Sign in with ChatGPT, MCP connector, project chat, source formatting | **Done**, not yet deployed anywhere; Sign in with ChatGPT left out (see follow-ups) |
| 4 | Writing: redact mode (capsules and running text kept in step), a redacted text per capsule, section and full drafts, built-in and custom prompts, presets with their own export modes | **Done**, not yet deployed anywhere |
| 5 | Working together: friends and their source libraries, comments, presence, activity, ownership transfer | **Done**, not yet deployed anywhere |
| 6 | Everyday comfort: undo, views, tags, languages | **Done** |
| 7 | The public server: free, no billing; deployment on the owner's server, quotas and abuse limits, email, terms, admin, CSP, monitoring, backups | **Done**, not yet deployed anywhere: deploying it on the owner's server waits for their go-ahead (see follow-ups) |
| 8 | Data and charts: graph capsules from CSV or JSON, table steps, a graph maker with kinds that fit the data, columns to roles, colours, interactive charts, AI chart help | **Done**, not yet deployed anywhere |
| 9 | Publishing online: a public link to a finished piece, with interactive charts, as a snapshot you republish, safe to show strangers | **Done**, not yet deployed anywhere |
| 10 | An API and a web app, on CQRS: a NestJS API with commands and queries, TypeORM on SQLite, OpenAPI, and the React app typed from it; a refactor with no change for users | **Done**, not yet deployed anywhere |
| 11 | The design pass: the design system's tokens, fonts and components, and the board, capsule panel, Write mode and library redrawn from its screens, in light and dark, on a phone too | **Done**, not yet deployed anywhere |
| 12 | Abuse limits: a write rate per account, text and deleted projects in the quota, writes refused well over it, the MCP connector's registration limit, terms enforced by the API, a race-free quota | **Done**, not yet deployed anywhere |
| 13 | Accessibility: an audit with axe, the keyboard and a screen reader, keyboard moves, focus and live regions | **Done**, not yet deployed anywhere; no screen reader was driven (see what was not verified) |
| 14 | Lighter builds: routes loaded on demand, a smaller precache and API image | Proposed |
| 15 | TypeORM 1 and an `npm audit` pass | Proposed |
| 25 | AI apps bring files: a picture or a table from the conversation or a link, a chart made from a table, and projects renamed, through the connector | **Done**, deployed on the owner's server (asked after deploying, built before 14) |
| 26 | Document styles: a style sheet per project (each text type's font, size, weight, italic, underline, colour, spacing; the page, page numbers, header and footer, table of contents), for Write mode, Word, the print view and published pages, set by AI apps too | **Done**, deployed on the owner's server |
| 27 | Footnotes and headings in the text: numbered notes of one's own, headings 2 and 3, for every output and for AI apps | **Done**, deployed on the owner's server |
| 28 | A paged preview, and the PDF it prints: real pages, page numbers, notes at the foot of the page, the table of contents with its page numbers | **Done**, deployed on the owner's server |
| 29 | AI where it can be used: the in-app AI shown only to people who connected one, AI apps first in Settings with how to connect ChatGPT and Claude, MCP-first words on the landing page | **Done**, not yet deployed |
| 30 | Trust in AI apps: links back to paperclip in every answer, warnings on what a change leaves inconsistent, undoing an app's changes from the activity, an app shown on the board while it works | **Done**, not yet deployed |
| 31 | Requests for the AI and comments for AI apps: a request written on a capsule, listed and answered by AI apps; comments read and written by them, credited to the app | **Done**, not yet deployed |
| 32 | The writing brief for AI apps: the piece's settings in `read_board`, the writing prompts as briefs, the whole piece as Markdown, search across projects | **Done**, not yet deployed |
| 33 | Sources' text: the text of PDF, Word, OpenDocument, EPUB and text documents read when stored, searched in the library, and read by AI apps page by page | **Done**, not yet deployed |
| 34 | Figure and paragraph display: figures' width, alignment, caption above or below, numbering and border; a first-line indent; sections from a new page; per-figure width, alignment and a page break, for every output and AI apps | **Done**, not yet deployed |
| 35 | More chart kinds: a chronology (events and periods on a time line, in lanes), and a treemap, a radar, a box plot, flows (Sankey) and a waterfall, in the graph maker, every output and for AI apps | **Done**, not yet deployed |
| 36 | The piece's structure: sections reordered anywhere (and by AI apps), front matter (subtitle, author, abstract) on the title page, cross-references to figures and sections, a caption per figure, Ibid. and short notes, a section's title in the piece and a hidden heading, a section from a new page, a connector per capsule and a flow check, a figure kept with its text, text wrapped around a figure, a preview that follows changes | **Done**, deployed 2026-12-05 |
| 37 | The front matter as a system: authors and co-authors in order with their affiliations (numbered when several), and the subtitle, authors, affiliations and abstract as text types of their own; the text after a figure on a side runs beside it | **Done**, on its branch, not yet deployed |

Lots 1 to 13 and 25 to 28 are done and run on the owner's server (below), open to
sign-ups since its operator, terms and email were set. Lots 29 to 35 (AI apps first, the
sources' text, figure display, more chart kinds) are done on their branch, waiting for the
owner's merge, which deploys them. Lots 14 and 15 are proposed, and lots 16 to 24 come
after (all in [docs/brainstorm.md](docs/brainstorm.md)). Decisions so far are listed in
[docs/brainstorm.md](docs/brainstorm.md#decided).

The scope of each proposed lot is in [docs/brainstorm.md](docs/brainstorm.md).

## Lot 37: the boundary

Asked on 2026-12-05 by the owner, writing the chess piece with an AI app: authors and
co-authors put in properly, the title area styled, and a picture on the right of the text
that comes before it in the board.

- **Authors as a list** (`writing.authors`): each with a name and an optional affiliation,
  in order. An affiliation shared by several authors is written once; with more than one,
  each is numbered and the names carry its number. A lot 36 line of text reads as one author,
  and a change may still give text (one author per line or after ";") or a list of names.
  The writing settings edit them as rows (add, move, remove); AI apps set them with
  `updateWriting`; `read_board` says them.
- **Text types for the front matter**: subtitle, authors, affiliation and abstract (its
  text; its heading stays a Heading 1), in the layout panel and `set_layout`, read by Write
  mode, the preview and PDF, Word (styles of those names) and published pages. Snapshots
  from before keep lot 36's look.
- **Text beside a figure on a side, from the blocks after it**: in the preview, the PDF,
  Word (already so) and published pages, the text after a wrapped figure runs beside it until
  the next figure or the section's end. Write mode keeps it inside the figure's block.

- **Room around one figure** (`display.space`, asked after the lot shipped): points added
  above and below a figure, and beside it when the text wraps; set by AI apps with
  `change_board` (Write mode's menu does not offer it yet, see below). Word puts an empty line
  of that height above and below, or widens the floating table's distance from the text.

## Follow-ups (out of lot 37)

- **Other front matter** (keywords, a date, a corresponding author's address, ORCID): asked
  as "etc." and left out until a piece needs one; keywords can stay the abstract's last line.
- **The room around a figure in Write mode's layout menu**: set through AI apps for now; a
  number field in a menu wants a small control of its own.
- **Write mode running later blocks beside a figure**: each block there has its editor and
  its tools, which a float across blocks would cover; the preview shows the real page.

## Lot 37: what was verified

- `npm run check` passes (412 tests). `core/test/front-matter.test.ts`: the forms a change may
  give the authors in (a list with affiliations, names, text by line or ";"), the ones
  refused; affiliations numbered only when several, each once; a lot 36 line of text as one
  author; undone by hand and in an app's run, from none and from some; the byline in Markdown
  and a snapshot; the four text types in every sheet and changeable.
- In a headless Chrome on the dev server, a project made through the API (three authors, two
  affiliations, the authors' style in bold small capitals, each section on a new page, a
  picture on the right at 40% before two text blocks): the preview's first page showed the
  subtitle, the names with their numbers and the two affiliations, the abstract; the second
  page started the section, with the next block's text beside the picture and then under it.

## Lot 37: what was not verified

- **Word and the published page** with the byline and the text beside a figure from later
  blocks: built from the same code paths as lot 36's, not opened.
- **The authors' rows in the writing settings**: type-checked and translated, not clicked.

## Lot 36: the boundary

Asked by the owner on 2026-12-05, from a writing session with an AI app on a real piece,
plus "a section can start on a new page". One branch, as asked. In:

- **Sections moved anywhere**: `moveTopic` takes `before` (a topic id, or null for the
  end) as well as `dir`, on the board's topic menu (to the start, to the end) and for AI
  apps through `change_board`, which did not list topic moves at all.
- **Front matter**: a subtitle, the authors and an abstract, in the writing settings
  (`updateWriting`), shown under the title (on the title page when there is one) in Write
  mode, the preview and PDF, Word, Markdown, published pages and `read_piece`.
- **Cross-references**: `{fig:<capsule id>}` and `{sec:<topic id>}` in a capsule's text
  become "Figure 3" and "Section 4", numbered from the piece's real order in every output;
  one that points nowhere reads "Figure ??" and is listed in the piece's checks.
- **A caption per figure**: a capsule's `caption`, used in place of its title after the
  figure's number; the source line under a figure no longer carries the raw link (the
  link stays in the notes and references), and captions wrap.
- **Repeated sources in notes**: a citation note that follows one to the same source
  reads "Ibid." (with its own page); a later one to a source already cited in full reads
  as a short form (family names, short title, page).
- **A section's own title in the piece** (`heading`, over the topic's name on the board)
  and a **hidden heading** (`hideHeading`): the section's text runs on from the previous
  one, without a heading, a number or a line in the contents.
- **A section from a new page** (`newPage` on a topic), over the layout's "each section on
  a new page".
- **A connector per capsule** (`connector`): how it follows from the previous one, shown
  above its block in Write mode, never printed; and **the piece's checks**: broken
  cross-references, figures referred to while unnumbered, and written blocks that start
  with no link to the one before (no connector, no linking word in English or French).
- **A figure kept with its text** (`display.keep`): the figure and the text of its block
  on the same page, in the preview and PDF, and in Word.
- **Text wrapped around a figure** (`display.wrap`): asked by the owner while the lot was
  being built, who widened its boundary to take it in rather than leave it for later. A figure set to
  the left or the right, narrower than the text, with the block's text running beside it,
  in Write mode, the preview and PDF, Word and published pages.
- **The preview follows changes**: an open preview makes its pages again when the board
  changes (an AI app's or a collaborator's edit), keeping its place.

## Follow-ups (out of lot 36)

- **Avoiding the gap a figure leaves at the foot of a page** by letting the text run on
  past it (a float to the next page's top): Paged.js has no page float, so it needs a
  layout pass of its own. A figure kept with its text is what this lot gives.
- **A preview beside the editor**: the preview stays a dialog over the app; it now follows
  changes made elsewhere (AI apps, collaborators), not typing in the same window.
- **A tab still running the previous version** replays a logged `moveTopic` with `before`
  as one place down, and shows its board in that order until it reloads (any gap in the
  log, a change of access, or a refresh). Old code cannot tell it is out of date: this is
  true of every new field of a change since lot 1, and wants a version in the log that
  makes an older client reload, a lot of its own. The server and up-to-date clients agree.
- **Cross-references as links** in Write mode, published pages and Word: they read as
  text ("Figure 3"); links need an anchor per figure in every output.

## Lot 36: what was verified

- `npm run check` passes. `core/test/piece-structure.test.ts`: cross-references read and
  written back (an escaped one stays text), numbered from the piece's order and following a
  moved section, "??" and a check when one points nowhere or to a hidden heading, resolved
  inside notes; a section's title in the piece, a hidden heading without a number and
  skipped by section references, in Markdown and the snapshot; a move in front of a topic
  undone, a deleted section brought back with its heading settings (undo and an app's
  run); the front matter in Markdown and the snapshot, the abstract's notes first; "Ibid."
  with its page right after the same source, a short form after another note; a figure's
  own caption after its number, and the source line without its link; the flow check
  (English and French linking words); a wrapped figure only on a side, at most 70% wide;
  an imported board keeping all of it. `core/test/ops.test.ts`: `moveTopic` with
  `before`, the topic's new fields, the capsule's new fields and the front matter.
- In a headless Chrome on the dev server, with a new account and a project made through the
  API (a hidden "Abstract" section moved first, a renamed section on a new page, front
  matter, a picture on the right at 40% with text around it and kept with its text,
  free-text sources with long links): Write mode showed the front matter, the hidden
  heading's chip and the flow checks on the two blocks that open with no link; the preview
  made three pages, looked at in screenshots: the front matter and abstract under the title,
  "Section 2" and "Figure 1" in the text, the picture on the right with the text beside it
  then under it, its caption numbered without the link, the renamed section on page 3, long
  links in the notes wrapping. With the preview open, a section renamed through the API
  showed in the pages a few seconds later. The Word file had the subtitle style, the
  picture in a floating table on the right (`w:tblpPr`, anchored to the text), a page break
  before the section, and the resolved references. The published page had the subtitle, the
  abstract, the floated picture in its block, and the caption without the link.
- Two things found there and fixed: a figure kept with a long text moved the whole block to
  the next page (now the figure keeps with the text's first lines), and a free-text
  source's link stayed in the caption.

## Lot 36: what the review found

A code review of the branch once the lot was built. Fixed:

- **Undoing an app's run that moved a section past another it changed** put them back in
  the wrong order and counted it as kept: sections now go back in front of the topic that
  followed them, the last first (tested).
- **`{sec:…}` read "Section 3" when the headings are not numbered**, and counted sections
  never printed: a reference now reads the section's title in quotes when the preset does
  not number sections, and only printed sections with a heading are numbered, in
  references and in headings (which also fixes a gap in a numbered piece's headings when
  a section is empty; tested).
- **"Ibid." after a page of the same work for the whole work**, which reads as that page:
  the short form now (tested).
- **`read_piece` lost a chart's source line**: back.
- **The preview kept a chart's old source line or alt text** after the source or the
  capsule was renamed: both are in the figure cache's key.
- Smaller: a hidden heading no longer takes the layout's "each section on a new page";
  a rename said together with the other changes to a topic; writing prompts and the AI
  menu name a section by its title in the piece.

Left, with its reason, in the follow-ups: a tab running the previous version replays a
move in front of a topic as one place down until it reloads.

## Lot 36: what was not verified

- **Word opened in Word or LibreOffice**: the floating table and `keepNext` were read in the
  file's XML, not seen laid out.
- **An AI app** moving sections, setting the front matter or writing cross-references: the
  changes go through `change_board` as the guide says, tested in core; no app was asked.
- **The French interface** on these screens, and a phone's width: the strings are
  translated (the i18n test), the screens were seen in English at desktop width.
- **The flow check on real prose**: a list of linking words; it will miss some links and
  flag some openings that read fine.

## Lots 29 to 35: what the review found

A code review of the whole branch, once the lots were done. Fixed:

- **A document replaced while its text was being read was never read again**: a read
  waiting its turn is shared, a running one no longer is (lot 33; tested).
- **pdf.js read on the API's own thread**, and the 60-second limit did not stop it: each
  document is read in a worker thread, ended at the limit or past 1 GB (lot 33). Checked
  on the compiled build, a PDF read through the worker and a broken one "failed"; **the
  time and memory limits themselves were not triggered**.
- **Undoing a call that emptied and deleted a topic** left the topic empty and the
  capsules out of it: the topics a call deleted come back before its capsules (lot 30;
  tested).
- **An activity line of more than 50 calls could not be undone**: the app sends them 50 at
  a time (lot 30).
- **`finish_request` could leave its answer while saying nothing changed** (a request
  withdrawn meanwhile): the request is marked done first, then the answer left (lot 31).
- Smaller: the search finds only the text of a source's current document; an app is
  warned only about the changes applied, on the board as saved; a figure that cannot be
  drawn keeps its number (tested); a source with no title shows its derived title among
  the document hits.

Kept: one branch for the seven lots, as asked (lot 29's boundary).

## Lot 35: the boundary

Asked by the owner on 2026-12-03, while lots 29 to 34 were being built ("we must also add
more graph kinds such as chronology"); built after lot 34 on the same branch. In:

- **A chronology**: events at a date, or periods from a start to an end date, each with
  its label, on one time line or in lanes by a column (a group, a person, a place), from a
  table like any chart.
- **Other kinds research writing lacks**: a treemap (parts of a whole, many of them), a
  radar (profiles across a few measures), a box plot (how values spread, by group), flows
  (a Sankey: from, to, how much) and a waterfall (how steps add up to a total).
- Each with its roles and what it is good for in the graph maker, its checks
  (`chartProblems`), drawn the same in Write mode, the preview and PDF, Word and published
  pages, and in `make_chart`'s format for AI apps and the in-app AI's chart help.

## Follow-ups (out of lot 35)

- **A chronology of the board's own dated capsules** (the timeline view's dates) as a chart:
  this lot draws chronologies from tables, as every chart.
- **Maps**: a kind that needs map data, a lot of its own.
- **Colours of a waterfall's rises and falls**: drawn in the theme's diverging pair; not
  settable yet.

## Lot 35: what was verified

- `npm run check` passes (384 tests). `core/test/chart-kinds.test.ts`: which tables allow
  each kind and why not; the roles guessed (a chronology's date and name, flows' from and
  to, a radar's measures); a radar under three measures, flows from and to one column, and
  a chronology's end of another type refused with the reason; a renamed column followed in
  `end`; a published chronology keeping its end column; a chronology in lanes with a period
  that ends before it starts drawn as an event, and said; a treemap by groups, biggest
  first, a negative part left out and said; a radar's round scales per measure; boxes from
  quartiles with an outlier as a point, and a note under five values; flows adding up, a
  flow to itself left out, and a loop drawn with its starts and ends apart; a waterfall's
  steps from the running total, and the total from zero, in the chart's language.
- In a headless Chrome on the dev server (the API on this branch, its three migrations run), with the test account: six charts made from six CSV tables (a chronology in lanes with periods and events,
  a treemap, a radar, box plots, flows, a waterfall) drawn on their cards, in Write mode
  and in the paged preview; looked at in screenshots of the preview's pages 3 to 5. Two
  things were found there and fixed: an event's label ran into a period's on the same lane
  (now above the mark), and the waterfall's total had the rising steps' colour (now grey).

## Lot 35: what was not verified

- **The graph maker driven by hand** with the new kinds: its role fields come from
  core's `rolesOf`; the charts were set through changes, not clicked together.
- **A published page's interactive charts** of the new kinds: the reader draws with the
  same ECharts set-up; no page was published with one.
- **The in-app AI's chart help and AI apps' `make_chart`** with the new kinds: their format
  lists them; no AI was asked for one.
- **Weight**: ECharts' chunk grows from 224 KB to 254 KB gzipped (custom series, treemap,
  radar, box plot, Sankey); it still loads only when a chart is shown.

## Lot 34: the boundary

Asked by the owner on 2026-12-03, after lots 29 to 33 were planned: "additional display
options handling graphs, images, paragraph and so on, available for mcp". In:

- **Figures in the layout** (a third part beside styles and page): their width (a share of
  the text width), alignment, the caption above or below, numbered captions ("Figure 1."
  in the piece's language, or a label of one's own) and a thin border around pictures.
- **Paragraphs**: a first-line indent in every text style; each section from a new page.
- **One figure's own display**, on its capsule: its width, its alignment, and a page break
  before it. An `updateCapsule` field, so it is in the history, undone and live.
- Write mode, the paged preview and its PDF, Word and published pages show them; the
  Layout panel and the block's menu set them; AI apps set them (`set_layout`'s guide and
  `change_board`'s).

## Follow-ups (out of lot 34)

- **Text wrapping around a figure** (beside it rather than above and below): each output
  wraps differently (Word anchors, the paged preview floats); a lot of its own.
- **A caption written for one figure**, other than its source and number.
- **The Markdown export** keeps no width or side: Markdown has none.

## Lot 34: what was verified

- `npm run check` passes. `core/test/layout.test.ts`: the figures' defaults, a capsule's
  display over the layout's, `figureCss`; the figures, `firstLine`, `sectionBreak` and a
  capsule's display checked and rounded, wrong ones refused with the reason;
  `core/test/ops.test.ts`: a display set, the same one changing nothing, an empty one being
  none, a wrong side refused; `core/test/writing.test.ts`: figures numbered in the order of
  the piece, "**Figure 1.** A photo of a club. Source: …" only when the layout numbers
  them, and published so with a figure's own display; `api/test/publishing.test.ts`: a
  published picture at 40% on the left with the layout's border and its numbered caption
  above it, and a link to a picture elsewhere at the layout's 80%.
- In a headless Chrome on the dev server (the API on this branch, its three migrations run), with the test account: figures numbered, captions above, a border and 80% in the layout, a picture at 50%
  on the right with a page break before it, a first-line indent of 18 pt and each section
  on a new page. Write mode: the frames' width and side, "Figure 1." to "Figure 7." above
  them, the dashed "A new page starts here" before the picture, a **How this block is laid
  out** menu on each block. The preview: the picture on page 2, Findings on page 3,
  paragraphs indented 24 px (18 pt). The break before the picture was first ignored there
  (an inline style, which Paged.js does not read); it is a class with a rule in the pages'
  CSS now. Word (its XML read): `firstLine` 360 twips in the body style, a page break
  before the picture, its paragraph on the right with a border and the picture 300 px wide
  (50% of the text), captions before their figures, Findings with `pageBreakBefore`, the
  charts 480 px wide.

## Lot 34: what was not verified

- **The Word file opened in Word**: its XML was read, not opened.
- **The Layout panel's new fields set by hand**: the layout was set through changes in
  the check; the panel itself was not screenshotted.
- **A published page in a browser**: its HTML is checked by the API test.

## Lot 33: the boundary

In:

- **The text of a source's document** read when it is stored or replaced: PDF (unpdf, MIT,
  page by page), Word (.docx), OpenDocument text, EPUB (chapter by chapter), plain text and
  Markdown. Kept in a table of its own beside the source, with a full-text index (SQLite
  FTS5); removed with the document. Read outside any transaction, one at a time, in the
  background; documents stored before lot 33 are read by a command (`sources:text`) or when
  an app asks for one.
- **The library's search** finds words inside documents, with the page and the passage.
- **The source's panel** says whether its text could be read (and why not: a scan, a
  format not read).
- **AI apps**: `read_source` gives a source's fields and its text by pages, or the
  passages where some words are; `search_library` finds words in documents too. The same
  access as the document itself: your sources, and those a project you are in cites.

## Follow-ups (out of lot 33)

- **Scans** (a PDF of pictures): OCR is a lot of its own; the panel says the text could not
  be read.
- **Old Word (.doc), RTF, spreadsheets and audio**: not read; each needs its own reader.
- **Searching the documents of friends' and shared sources** from the library: the search
  covers your own documents; AI apps read a shared one through its project.
- **Reading a document's text in the app** (a reader view): the text is for search and
  AI apps for now.

## Lot 33: what was verified

- `npm run check` passes. `api/test/source-text.test.ts`: a PDF read page by page (a
  real one, written by the test, read by pdf.js), Word, OpenDocument, an EPUB in reading
  order, plain text, a picture and a table not read and why, a broken document "failed", a
  PDF with no text "a scan"; the search's words; a PDF stored, read, found on its page with
  the words marked, not by another account; replaced by a text file, found by its new
  words only; its document removed, its text and index rows gone; documents stored before
  lot 33 read on demand and by `ReadAllSourceTextsCommand`; a deleted source taking its
  index rows. `api/test/mcp.test.ts`: `search_library` finding a passage inside a
  document, `read_source` giving the first pages, one page, the passages holding a word,
  the owner's note to the owner only, and a source of another member through a project
  citing it.
- The compiled API reads a PDF with unpdf (an ES module, loaded from the CommonJS build).
- In a headless Chrome on the dev server (the API on this branch, its three migrations run), with the test account: a two-page PDF stored from the page; the library's search "grandmasters gender"
  listed it under **Inside your documents**, p. 2, the two words marked; its panel said
  "Its text is read (2 pages)…".

## Lot 33: what was not verified

- **Large documents**: a 300-page book's time and memory to read, and the 60-second limit,
  were not tried; the tests read small documents.
- **Documents from the wild**: Word and EPUB files made by Word, Pages or Calibre; the
  tests build small ones by hand.
- **The deploy step** reading the documents stored before lot 33: it runs on the next
  deploy (`scripts/deploy.sh`).

## Lot 32: the boundary

In:

- **`read_board` names the piece's settings**: its preset, language, citation style, style
  notes, the length aimed at and the words written.
- **The writing prompts as briefs**: `list_prompts` gives the built-in prompts, yours and
  those shared with the project; `writing_brief` fills one for a block or a section (the
  same variables as in Write mode) and says how to give the answer back (`change_board`).
  Your own prompts work from ChatGPT or Claude without a key here.
- **`read_piece`**: the piece as Markdown, as the Markdown export writes it (sections in
  order, numbered notes, references), figures named in words, by section when it is long.
  The export and the tool share core's writer.
- **`search_boards`**: the search across projects (lot 6's), for AI apps.

## Follow-ups (out of lot 32)

- **MCP prompts** for apps that show them (Claude): the briefs would be the same text.

## Lot 32: what was verified

- `npm run check` passes. `core/test/piece-markdown.test.ts`: the whole piece (title,
  sections, figures as the caller writes them, citations and notes), and one section with
  only its notes and each block after its capsule. `api/test/mcp.test.ts`: `read_board`
  naming the preset, language, citation style, words written and aimed at and the style
  notes; `read_piece` whole and by section; `list_prompts` with the built-in prompts and
  one of the person's; `writing_brief` filling Draft for a section with what the person
  adds and how to save the answer, refusing a block's prompt for a section, filling the
  person's prompt for a block; `search_boards` with a link to the capsule.

## Lot 32: what was not verified

- **A Markdown export downloaded** since its text comes from core's writer: the same code,
  not downloaded.
- **ChatGPT or Claude running a brief** end to end.

## Lot 31: the boundary

In:

- **A request on a capsule**: what you ask the AI ("find a source for this", "write it
  up"), up to 1,000 characters, set with the existing "waiting for AI" mark. An
  `updateCapsule` field (`ask`), so it is in the history, undone and live. Set and withdrawn
  in the capsule's panel, which shows the answer once there is one.
- **AI apps answer them**: `list_requests` gives the requests waiting in the projects you
  can edit; `read_board` marks them; `finish_request` marks one done and leaves the app's
  answer as a comment on the capsule.
- **Comments for AI apps**: `read_comments` and `add_comment`, a comment credited to the
  app ("via ChatGPT"), shown so in the app.

## Follow-ups (out of lot 31)

- **Requests on a section**, not only a capsule.
- **The in-app AI answering requests**: AI apps do; the chat could later.
- **The import format** does not carry a request's words yet.

## Lot 31: what was verified

- `npm run check` passes. `core/test/ops.test.ts`: a request set with its words, said once
  in the history, edited, done, cleared, too long refused, replayed the same;
  `core/test/undo.test.ts`: undone like any field. `api/test/mcp.test.ts`: `list_requests`
  giving the request with its project, topic and words; `read_board` marking it;
  `finish_request` leaving the answer as a comment via the app and marking the request
  done; a capsule with no request refused; `add_comment`, `read_comments` and
  `resolve_comment`; the comments' `via` in the app's list.
- In a headless Chrome on the dev server (the API on this branch, its three migrations run), with the test account and an AI app connected to it (a consent row put in the dev database for the check,
  and removed after): **Ask an AI…** in the capsule's panel, the request written and
  saved, "Waiting for an AI: Find the federation report and cite it.", and the card's AI
  mark.

## Lot 31: what was not verified

- **A comment "via" an app** in the browser: in the API's list; its look in the panel was
  not seen.
- **ChatGPT doing a request** end to end.

## Lot 30: the boundary

In:

- **Links back**: what a tool answers about a project ends with its address in paperclip,
  and the capsule's when it is about one.
- **Warnings**: `change_board` (and the tools built on it) also says what the changes leave
  inconsistent on the capsules they touched, without refusing them: marked written with no
  text, a quote or a study citing nothing, a picture or a figure with nothing to show, a
  page with no source, left in the inbox. `read_board` marks the first of them. This is
  the answer to "a capsule should not be written with no text" (asked on 2026-12-03): a
  signal the AI acts on in the same turn, not a refusal that stops an import halfway.
- **Undoing an app's changes**: each call that changes a board keeps what undoes it; the
  activity offers **Undo** on an app's lines, which puts back what the app changed, except
  what someone changed again since. Credited to the person who undoes.
- **An app on the board while it works**: the board's presence shows the app for two
  minutes after it last read or changed the project.

## Follow-ups (out of lot 30)

- **Undoing an accepted chat proposal** the same way: the in-app AI's changes go through a
  proposal the person reviewed; the same table would hold them.
- **An app undoing its own last call** (a tool): undoing is the person's, from the
  activity.

## Lot 30: what was verified

- `npm run check` passes. `core/test/runs.test.ts`: a call's changes all undone when
  nobody touched them; what someone changed again since kept and counted; the text put
  back without marking the capsule written; a deleted capsule back at its place, unless it
  left the trash since; a call undone twice changing nothing; the warnings on the capsules
  touched (never others), and in the outline. `api/test/mcp.test.ts`: an answer with its
  warnings and the link to the project, `read_board`'s link apart from its JSON, the app in
  the board's presence, the activity's `undo`, the undo answering `{ undone: 2, kept: 1 }`,
  refused to a stranger, and once only.
- In a headless Chrome on the dev server (the API on this branch, its three migrations run), with the test account: a call of an app made through `ChangeBoardCommand` on the dev database (a capsule
  marked written with no text, a topic's description changed), whose answer warned "is
  marked written but has no text"; in the activity, "Check AI (AI) added 1 capsule,
  changed a topic or a setting" with **Undo these changes**; clicked: "Undone.", the
  capsule gone, the description back, the button gone.

## Lot 30: what was not verified

- **The app shown on the board in a browser**: the call came from another process than
  the API, whose presence lives in memory; the API test checks the presence entry.
- **How ChatGPT and Claude show the links and warnings**: they are text in the answers.

## Lot 29: the boundary

Built with lots 30 to 35 on branch `lots-29-34-mcp-first`, one commit per lot, one pull
request: the same exception to "one lot per branch" as lots 26 to 28, asked by the owner
("go for everything 29 to 33, review when you're done"; 34 and 35 asked on the way), the lots touching the connector in
turn. In:

- **The in-app AI shows only to someone who connected one** (their own key, or this
  server's Ollama): the board's **Ask your AI** and its chat, Write mode's AI menus and its
  prompts, **Fill in with AI** in the library, the graph maker's AI help. Hidden until
  that is known, so nothing flashes. A connected AI app does not count: those buttons
  cannot reach it.
- **"Waiting for AI"** (the capsule mark, its filter, its panel) shows when some AI can
  answer it: one inside paperclip, or an AI app (lot 31 makes apps answer it).
- **Settings**: **AI apps** first, as the main way, with how to connect ChatGPT and Claude
  and a first thing to ask; the own-key card after it, folded and marked optional when
  nothing is connected.
- **Words**: the landing page and the writing settings' hints say AI apps, not only "your
  AI".

Nothing changes on the server: its AI routes answer without a connection as before.

## Follow-ups (out of lot 29)

## Lot 29: what was verified

- `npm run check` passes; every new sentence has its French.
- In a headless Chrome on the dev server (the API on this branch, its three migrations run), with the test account (no AI connected inside paperclip) and an AI app connected: no **Ask your AI** on
  the board, no AI menu in Write mode, **Ask an AI…** in the capsule panel; Settings lists
  **AI apps** before **AI inside paperclip** (optional), the latter folded behind **Connect
  an AI with a key**, with the steps for ChatGPT and Claude and a first thing to ask.

## Lot 29: what was not verified

- **The ChatGPT and Claude steps against those apps' menus today**: their labels change;
  written from their settings as they were.
- **With an AI connected inside paperclip** (a key): no key was used in the check; the
  buttons show on the condition **Fill in with AI** has used since lot 3.
- **With no AI app and no key**, in the browser: "waiting for AI" hidden is the same
  condition, false; not driven.

## Lot 28: the boundary

In: a **Preview** in Write mode showing the piece as pages of the project's paper, with its
styles, a title page, the contents and their page numbers, the header, footer and page
numbers from the chosen page, and notes at the foot of their page; the PDF printed from
those pages (**Export › PDF**), which replaces lot 4's print view; Paged.js (MIT) loaded
on demand, its CSS through constructed style sheets so the app's CSP stays as it is.

## Follow-ups (out of lot 28)

- **Exact page breaks around long figures**: a figure is kept whole and goes to the next
  page with the text after it, which can leave space at the foot of a page.
- **A PDF made on the server**, without a browser: not needed while the browser prints.
- **Word**: still paginates itself (decided).

## Lot 28: what was verified

- `npm run check` passes; `web/test/paged.test.ts`: the page's CSS (paper in millimetres,
  margins, notes floated, the marker counter), numbers from page 3 in roman (–, –, i, ii,
  iii), none when hidden, the header, footer and number in their places and joined where
  they share one, nothing on the title page.
- In a headless Chrome on the dev server, a piece with a title page, contents to heading 2,
  numbers from page 3 in roman at the bottom right, a header with the title, Letter paper,
  three notes of its own and citation notes: the preview showed the pages at 816 × 1056 px
  (Letter), the title page bare, the contents page with only the header, then i, ii, iii;
  the contents gave "The hook i, Context i, What the dust says ii"; each note at the foot of
  its page. Chrome's own PDF of the preview (`printToPDF`) had the same pages, Letter, the
  same contents and numbers, the pictures, and the notes numbered 1 to 12 in the piece's
  order (a first run numbered every note on a page alike: the marker counter was wrong,
  fixed). Two more bugs found and fixed there: text in the dark theme's ink on white paper
  (the theme is light while the preview is open), and pictures freed before they were drawn
  in development's double mount.
- **The production build under the production CSP** (nginx's header, served by a local
  proxy to the dev API): the preview made 7 pages, numbers i to v from page 3, notes at the
  foot, the fonts loaded, and Chrome reported **no** CSP violation (a first run reported the
  empty `<style>` Paged.js makes; it is now kept out of the page).

- **The review of the three lots** (`/code-review high`) found nine problems, all fixed
  and tested: a layout change could not be undone (its undo now takes out what it added and
  puts back what it changed or reset, `layoutUndo`, tested in `core/test/undo.test.ts`); a
  Word bullet list named its style twice, which Word reads as damaged XML (one style per
  list paragraph now, checked in the generated XML); dragging across the colour picker sent
  a change at each step (sent once chosen now); resetting what was never set stored nulls
  and a change of nothing; line heights stored as 1.1500000000000001; the preview moving
  the focus back to Close whenever the page behind re-rendered; the Note button able to
  push a text past its limit; a raw colour in the page's CSS (a token now); and the three
  lots on one branch (the owner's request, said in lot 26's boundary). The test the
  definition of done asks for in `core/test/ops.test.ts` found one more: a layout change
  that changed nothing was still a change on a board that never chose a language (the
  writing settings are compared key by key now).

## Lot 28: what was not verified

- **Printing from the print dialog** by hand, and other browsers' print engines: the PDF
  was made by Chrome's `printToPDF`, as its print dialog does.
- **A long piece** (dozens of pages, many charts): Paged.js was run on seven pages.
- **On a phone**: the preview shows real-size pages, which a phone scrolls sideways.

## Lot 27: the boundary

In: `^[…]` notes of the author's own in a capsule's text, numbered with the citation notes
in the order of the piece, whatever the citation style; `##` as a heading 2 and `###` as a
heading 3; Write mode, Word (real footnotes, heading styles 2 and 3), the Markdown export
(`[^n]`), the print view and published pages; a **Note** button in the block editor; the
AI's writing prompt, the connector's instructions and `change_board`'s guide, and the
outline's note count.

## Follow-ups (out of lot 27)

- **Notes at the foot of their page** in print: lot 28's paged preview; until then the
  print view lists them at the end, as before.
- **Underlined words inside a text**: underlining is a style of a whole text type (lot 26);
  Markdown has no inline underline, and none was asked for words.
- **Pieces published before lot 27** keep their headings as `<h3>`: their snapshot has no
  heading levels.

## Lot 27: what was verified

- `npm run check` passes (342 tests). One run in two of the full check had lot 12's flaky
  AI test fail; it passed on the next.
- `core/test/notes.test.ts`: `^[…]` read with emphasis and links inside, never a note in a
  note, empty, unclosed and escaped ones left as text; a note's words not counted; `#`,
  `##` as heading 2 and `###`, `####` as heading 3; two notes and a citation numbered 1, 2,
  3 and the next block's note 4; the text written back as `### Later` and `Then[^4].`; the
  author's notes kept in the author-and-year style; the outline counting 2 notes.
- `api/test/publishing.test.ts`: a published page calls the author's note 1 and the
  citation 2, lists "Over *ten* years." with its emphasis, and styles the heading 2.
- In a headless Chrome on the dev server: the Note button, with "the air of the past"
  selected, makes `Ice cores keep ^[the air of the past].`, leaves the cursor in the note
  and the focus in the text; once saved, the note is the piece's first.

## Lot 27: what was not verified

- **Word's footnotes and headings opened in Word**: the export uses the same footnote runs
  as the citations' since lot 4, not opened here.

## Lot 26: the boundary

Asked by the owner on 2026-12-03, with lots 27 and 28; built on branch
`lots-26-28-document-layout`, one commit per lot, one pull request: an exception to "one lot
per branch", asked by the owner ("do all the lots, then review, then the PR"), the three
lots touching the same files in turn. In:

- **A style sheet per project** in the writing settings: twelve text types (title,
  headings 1 to 3, body, quote, list, caption, note, references, header, footer), each with
  a font, size, bold, italic, underline, colour, capitals, alignment, line height, spacing
  and indent; the page (A4 or Letter, margins, a title page, page numbers from a chosen page
  and number, where, arabic or roman, a header and a footer line, a table of contents and
  its depth). Each preset brings its sheet; a board keeps only what it changed.
- **Changed by `updateWriting`**, merged rather than replaced, so it is in the history,
  undone, live and replayed the same everywhere.
- **A Layout panel** in Write mode, saved as it is set.
- **Twelve free font families**, served by paperclip, fetched only when used.
- **Write mode, the print view and published pages** show the styles; **Word** gets them as
  Word styles, with the page, the contents, the numbers, the header and footer, and the
  fonts embedded.
- **AI apps**: `read_layout` and `set_layout`.

## Follow-ups (out of lot 26)

- **The print view's paper size and margins**: the print view is replaced by lot 28's
  paged preview, which sets the page; until then the browser's print settings decide.
- **Word's page numbers when they start several pages into the text**: Word lays its pages
  out itself, so they start on the text's second page there; the preview (lot 28) is exact.
- **Glyphs outside Latin and Latin Extended in Word**: the embedded faces are the Latin
  subsets; a Greek or Cyrillic letter falls back to another font in Word.
- **A style library shared between projects**: a sheet is one object to copy, later.

## Lot 26: what was verified

- `npm run check` passes: type-check, lint, 337 tests, the build, and the OpenAPI file and
  web types current.
- `core/test/layout.test.ts`: every text type has a full style; the thesis sheet (title
  page, contents, numbers from 2, justified body); a change checked (unknown keys, ranges,
  rounding, colours) and refused with its reason; stored as only what differs, `null`
  putting a setting back; `updateWriting` merging two changes and keeping them across a
  change of preset; its line in the history; a style as CSS; roman page numbers.
- `web/test/woff.test.ts`: each of the twelve fonts' WOFF files back into TrueType with
  its tables (`cmap`, `glyf`, `head`, `name`) at their lengths.
- `api/test/mcp.test.ts`: `read_layout` and `set_layout` through the connector (a change
  credited to the app, merged into what the board stores, a wrong font and a page 0
  refused with the reason); `api/test/publishing.test.ts`: the published page's title and
  notes carry their styles inline, and no colour when none is set.
- In a headless Chrome on the dev server (scratchpad scripts): the Layout panel opens from
  Write mode's toolbar; choosing EB Garamond for heading 1 restyles the section headings at
  once and the font loads. A Word export of a piece with a title page, contents, numbers
  from page 3 in roman, a header with the title, Letter paper and a coloured heading 1:
  the file has the 16 faces of its 4 fonts embedded, Letter pages, the contents field (1
  to 2 levels, linked), the header with the title, `lowerRoman` numbers starting at 1 on
  the text's section, Word asked to update fields, Heading 1 in EB Garamond 18 pt #1f3a5f
  and the body in Source Serif 4.

## Lot 26: what was not verified

- **The Word file opened in Word**: its parts were read, not shown by Word or LibreOffice.
- **A real browser's look of every font and style**: one font change was looked at; the
  others are set the same way.
- **Published pages in a browser**: their HTML was tested, not looked at.

## Lot 25: the boundary

Asked by the owner once ChatGPT was connected: an AI app can add pictures and tables, make
charts, and rename projects, as a person can in the app. Branch `lot-25-app-files`. In:

- **`rename_project`**: a project's new title (editors and owners, as in the app).
- **`add_image`**: a picture on a capsule, from a file the person gives the app in the
  conversation (ChatGPT's file inputs, `openai/fileParams`) or an https link. Stored like an
  upload (PNG, JPEG, GIF, WebP, AVIF, `MAX_UPLOAD_MB`, the project owner's quota), the type
  read from the bytes, never from the sender; the capsule's change is credited to the app.
- **`add_dataset`**: a CSV, TSV or JSON table into the library, as a source of kind
  statistics with its file, from a file in the conversation, an https link, or the text
  of the table in the call. It is read first: a table paperclip cannot read is refused
  before anything is stored. Answers its columns.
- **`read_dataset`**: the columns, their types and the first rows of a table in the
  library, to choose a chart.
- **`make_chart`**: a chart on a capsule from a table of the library, in paperclip's chart
  format (the one the AI chart help of lot 8 writes), checked against the table: a column
  that does not exist or does not fit is refused with the reason, so the app corrects it.
- **Fetching a file from a link**, for the two above: https only, to public addresses only
  (each address checked when connecting, redirects included), within the upload and
  document limits, 20 s at most. It is the start of lot 22's safe fetch, not all of it.
- Tests through the connector, and the module README, README.md and the connector's
  instructions.

## Follow-ups (out of lot 25)

- **Other documents from the conversation** (a PDF, a Word file into the library): this
  lot takes pictures and tables, which have a place on the board; documents belong to lot
  21's library intake.
- **Claude's connectors send no files**: Claude can give a link, or write a table into the
  call. Nothing to build until Claude passes files to connectors.
- **A limit on fetches shared between processes, and per address**: the 60 links an hour
  per account live in memory, like the other limits (lot 22 takes the fetch further).

## Lot 25: what was verified

- `npm run check` passes: type-check, lint, 329 tests (one skipped: core's import of the
  chess board, whose file was moved), the build, and the OpenAPI file and web types current.
  In one of three full runs, lot 12's flaky AI test ("answers one question at a time") got
  200 twice instead of 200 and 409; it passed alone three times and in the next full run.
- `api/test/mcp.test.ts`, through the MCP client SDK with the app's token (links answered
  by the test, no network):
  - the eleven tools listed, `add_image` and `add_dataset` with `openai/fileParams`, and
    `make_chart`'s description holding the chart format;
  - `rename_project` trims and saves the title;
  - `add_image` from a conversation file (`download_url`, `file_name`): stored as
    `share.png`, `image/png` read from the bytes although the link said
    `application/octet-stream`, set on the capsule, credited to the app; HTML that calls
    itself a PNG refused; a capsule that is not there refused with no fetch; a link that
    answers 404 refused, the picture unchanged; a capsule deleted while its picture
    downloads leaves no upload behind;
  - `add_dataset` from a link (semicolons and decimal commas read, `players.csv` stored as
    `text/csv` with kind statistics) and from text; a table that cannot be read refused
    with nothing added to the library;
  - `read_dataset` on its own table; refused on another person's table and on a source
    with no table;
  - `make_chart`: a missing column refused with the columns there are, a step naming a
    missing column refused, a line chart and a sorted and cut bar chart set and credited.
- `api/src/common/fetch/public-fetch.spec.ts`: 27 addresses off the public internet
  refused, and text that is no address, (private, loopback, link-local, shared, reserved, multicast, IPv4 written as
  IPv6 both ways), 8 public ones let through; http, `file:`, a non-link and a link with a
  password refused; `127.0.0.1`, `[::1]`, `[::7f00:1]`, `10.0.0.1`, `169.254.169.254` and
  `localhost` refused before connecting; the 61st link in an hour refused for one account
  and not another; PNG, JPEG, GIF, WebP and AVIF (major or compatible brand) read from their
  bytes, SVG and HTML not.
- Against the real internet, with the built API: a Wikimedia picture fetched through its
  redirect (170 KB, JPEG read from the bytes); `localtest.me`, a public name for
  127.0.0.1, refused; a redirect to plain http refused; a 5,000-byte file over a 1 KB
  limit refused.
- The review (`/code-review medium`) found nine problems, all fixed: a picture left stored
  and counted when the capsule went away during the download; fetches with no limit per
  account, and before a full storage was noticed; a missing file answered as a server
  error; AVIF files whose brand is among the compatible ones refused; IPv4-compatible IPv6
  addresses (`::7f00:1`) let through; a slow file cut off answered with the wrong reason
  (or never answered); a compressed answer read as the file; a file name cut at any dot;
  and a stale comment.

## Lot 25: found once it was used

ChatGPT drew the chess article's charts and put its pictures in, then reported two things:

- **`read_board` showed neither the picture nor the chart** of a capsule, so the app could
  not check its own work. The outline now marks `picture` (or `picture not uploaded`, for a
  name an imported board carries), and a full read gives `picture` and `chart`.
- **A chart card spilled into the next column** when the table cited had a long title.
  Lot 8's `.capsule.has-chart` rule made the card wrap, a leftover of the card before lot
  11, when it was laid out in a row; since the card became a column, each wrapped line took
  its longest content's width, so the citation stopped being cut short and pushed the
  chart and the "to check" box out with it. The rule is gone: a chart card is the width of
  the others and cuts its citation like them. Checked in Chrome with long titles: every
  card 280 px in a 300 px column, the citation 254 px, nothing wider than its card.

## Lot 25: what was not verified

- **ChatGPT's file inputs for real**: the shape (`download_url`, `file_id`, `mime_type`,
  `file_name`) is OpenAI's documented one, sent by the test; no file was given to ChatGPT.
  A forum report says the mobile app sends a bare id instead: such a call is refused by
  the tool's schema.
- **A redirect to a private address on the real internet**: the public redirect services
  tried refuse to send one. A redirect goes through the same checks as the first link
  (the redirect to plain http shows it), and a name resolving to 127.0.0.1 is refused.
- **A slow or compressed file from a real server**: the time limit and the compression
  refusal are read in the code, not run.

## Deploying on the owner's server

After lot 13 (2026-12-03), on the owner's VPS beside their other apps, as those deploy:
GitHub Actions runs one SSH command and the server builds. In the repository:
`scripts/deploy.sh` and `.github/workflows/deploy.yml` (docs/deploy.md, sections 7 and
"Deploying from GitHub"), the web container published on `127.0.0.1` only by default
(`BIND_ADDRESS`), each container's log capped at 50 MB, and health checks every 2 s while a
container starts, so a deploy waits seconds rather than 30. On the server: the checkout and
its `.env` (its own `AUTH_SECRET`), the host's nginx in front with a Let's Encrypt
certificate, and systemd timers for the nightly backup and purge (the server has no cron).

Verified, on the server:

- Deploys: the first, building everything, in 174 s; one where `core/` changed in 96 s; with
  nothing to rebuild, 14 to 20 s. Each running version was backed up first.
- A version whose API throws at start: the deploy showed its log, started the previous
  images again (healthy, the site answering), named the backup, and failed.
- HTTPS answers and plain HTTP redirects to it; the web container logs the visitor's own
  address, so `REAL_IP_FROM=172.16.0.0/12` is right for a proxy on the same machine.
- The other sites on the machine answered 200 after each nginx reload.
- The backup and purge timers, started once by hand, wrote their line to the journal.
- The workflow, pushed before its secrets exist, ended green with its notice in 8 s. With
  them, started by hand, it deployed in 26 s (17 s on the server); the key it uses is
  limited to the deploy (the command it sends, `deploy`, ran the deploy script instead).

Not verified:

- **A deploy started by a push** rather than by hand: the same job, on its first push
  after this.
- **Email**: no SMTP yet (the operator, the terms and the admin address are set). Sign-ups
  stay closed (`SIGNUP=invite-only`) until it is.
- **Backups off the machine**: they stay in the data volume, on the server's disk.

## Lot 13: the boundary

Accessibility, before deploying, from the row and the follow-ups that name lot 13. Branch
`lot-13-accessibility`. The audit came first (axe in Chrome on every screen, the keyboard
through each, and the accessibility tree Chrome gives a screen reader); what it found is
what this lot fixes. In:

- **Moving a capsule with the keyboard**: on a card, Alt (Option on a Mac) with the arrow
  keys moves it up and down its topic, and to the topic before or after; **Move up** and
  **Move down** in the capsule's menu do it too. Focus stays on the card and its new
  place is read out. In Write mode, a block moved into another section keeps the focus on
  its button, and its new place is read out.
- **A name for every control**: words hidden on a phone stay for screen readers on
  buttons and links (**Share**, **Projects**, **Import**, the save state, and the rest);
  a card is named by its title, with its kind, status, marks, source and note as its
  description, instead of a label that hid its text; the account button names who is
  signed in; the outline's word counts say they are words.
- **Focus**: back where it was when a panel closes (a capsule, a source, the chat, the
  writing settings) and when a dialog opened from a menu closes; menus take the focus,
  move with the arrow keys, Home and End, and close on Escape or Tab back to their
  button; the phone's topic tabs and the radio groups (theme, AI provider, what an
  import prompt asks for) move with the arrow keys; the chat takes the focus when it opens.
- **Live regions**: one announcer that is heard under an open dialog too; toasts read
  through it, and a toast with a button waits while it is hovered or focused; the save
  state read out when it goes offline, fails, or recovers; the chat's answer read once
  finished, not word by word; errors after a submit in Settings, and a topic's name
  refused, as alerts.
- **Structure**: one `h1` on each page and all content in landmarks (the project page and
  its toolbar, the not-found page), headings in order on the projects page, cards as
  headings under their topic's.
- **The terms screen** (lot 12's follow-up) offers to export one's data and to delete the
  account, which the API already allows before accepting.
- **The interface opens in English** (the owner's decision during the lot): French only
  when chosen in Settings, which no longer offers "Same as the browser".
- **A guard test** (`web/test/a11y.test.ts`) for the classes of bug fixed: a button or
  link with only an icon and no name, words hidden on a phone that were a control's only
  name, and `aria-pressed` on a radio.

## Follow-ups (out of lot 13)

- **The status as the design's chip with a menu** (lot 11's follow-up): it stays a native
  select, which every screen reader and keyboard already handles; a custom listbox would
  be built and tested for looks alone.
- **Dragging in Write mode's outline** has no keyboard of its own: the blocks' **Move up**
  and **Move down** do the same, and keep the focus now.

## Lot 13: what was verified

- `npm run check` passes: type-check, lint, 323 tests, the build, and the OpenAPI file and
  web types current (`api/openapi.json is current`).
- `web/test/moves.test.ts`: a capsule moves up and down its topic and stops at either end,
  moves to the topic beside it at the same place (or last, or into an empty topic), does
  nothing for a missing capsule, and the place announced is the place the operation gives.
- `web/test/a11y.test.ts` finds nothing in the app, and finds each of its three cases in a
  file written to have them.
- In Chrome against the dev server, with axe-core 4.14.1 injected (scratchpad scripts, not
  committed), **no violation** on:
  - the projects, library, friends, search and settings pages, a project's board, list,
    table, timeline and Write mode, and the not-found page, in light and in dark;
  - the same with the account menu, the filters, a capsule panel and its menu, and a
    source panel open;
  - the dialogs: new project, import a board, add a source, library import,
    share, activity, trash, delete project, import a conversation, prompts, publish, and
    the writing settings panel;
  - a phone's width (a 390px frame): the board with its topic tabs, and Write mode;
  - the terms screen with its delete form open (the dev server asks for no terms, so the
    session's state was set in the page).
- The keyboard, in Chrome on a Mac:
  - Option+↓ and Option+→ on a card move the capsule, the focus stays on it in its new
    column, and the announcer says "Moved: 2 of 3 in Unsorted." and "Moved: 2 of 2 in The
    hook."; Option+→ does not leave the page.
  - Enter opens a card's panel and Escape closes it with the focus back on the card;
    deleting the capsule from its menu leaves the focus on the board, not on nothing.
  - A menu opens on its first item, moves with ↓ and End, and Escape returns to its
    button; a dialog opened from the project menu gives the focus back to **Project
    options**.
  - A source panel and the writing settings give the focus back when they close; the
    chat opens on **Connect an AI** (no AI connected) and Escape returns to its button.
  - In Write mode, **Move down** on the last block of a section moves it into the next and
    keeps the focus on **Move down**: "Moved: 1 of 4 in Context."
  - The phone's topic tabs are one Tab stop moved with the arrow keys; Settings' theme
    moves with the arrow keys and Home.
- Announcements: a toast is read through the page's region, or the open dialog's when one
  is open; a toast stays while hovered (7 s) and leaves after; the save state says when
  the board goes offline and when it is back (requests made to fail in the page).
- The accessibility tree Chrome gives a screen reader (`read_page`): cards are headings
  whose button is the title, the account button is "Account: <name>", the toolbar is the
  region "Tools", and the project's `main` starts with its `h1`.
- English by default: with French first among the browser's languages, the app opens in
  English (`<html lang="en">`), and Settings offers English and Français only.
- The review (`/code-review medium`) found seven problems, all fixed and tried again in
  Chrome: toasts that could stay for good once a toast's button had been used (a browser
  that fires no blur when the focused button goes); "Saved." read out while a refused save
  was still being retried (now said once it is saved: with two 429s injected in the page,
  "Not saved." then "Saved." only after the save went through); a keyboard move refused by
  the server told to screen readers only (now a toast); Tab in a menu that stopped on the
  menu's button (now goes on to the next control, and Shift+Tab to the one before);
  focus going back to the card opened before after a click on another card's text (a
  click now puts the focus on the card's title, and Escape comes back to it); the chat
  taking the focus late from a field the person had moved to; and the drag's picture of a
  card repeating its ids.

## Lot 13: what was not verified

- **A real screen reader**: no VoiceOver, NVDA or TalkBack was driven. Names,
  descriptions and roles were read from Chrome's accessibility tree, and announcements
  from the live regions' content, not heard.
- **Other browsers**: Chrome only. Firefox and Safari were not tried; the announcer relies
  on `:modal`, the toasts on the popover API.
- **A phone**: only a 390px frame in desktop Chrome; no touch device, no zoom to 200%.
- **The admin page** (it needs `ADMIN_EMAILS` on the server), the graph maker, and a
  published page with charts were not audited.
- **The chat with an AI answering**: the log is `aria-busy` while an answer streams, read
  from the code; the chat was audited with no AI connected.
- **Alt and the arrow keys on Windows and Linux**: tried on a Mac only, where it is
  Option; the handler stops the browser's own Alt+← and Alt+→ (back and forward) only
  while a card has the focus.
- **A toast's button in Firefox and Safari**: the fix reads where the focus is instead of
  waiting for a blur; it was tried in Chrome only.
- **The terms screen's export and delete for real**: the screen was audited in a state set
  in the page; the API's side (export open before accepting) is lot 12's test, and
  deleting an account is Better Auth's own route.

## Lot 12: the boundary

Abuse limits, from lot 7's follow-ups, so that a public server's disk is bounded by its
quotas and nothing an account writes escapes them. In:

- **A write budget per account** (`WRITE_MB_PER_HOUR`, 20 by default, `0` for none): the
  bytes of board changes, comments, AI chat messages and source entries an account sends
  in the last hour. Past it, 429 `WRITE_LIMIT` with a `Retry-After`. In memory, like the
  other rate limits.
- **Text counts in the quota**: comments and AI chats (messages and proposals) count for
  the project's owner, with the boards; source entries count for the library's owner, with
  the documents. They were left out by lot 7 as small; with nothing else bounding them,
  they are what a script would fill.
- **Writes refused well over the quota**: when the owner stores more than 110% of their
  quota, board changes, comments, AI chat and source entries answer 413
  `QUOTA_EXCEEDED`, saying how to free space. The 10% lets someone at their limit keep
  writing while they tidy up. The usage is cached a minute per owner.
- **Deleted projects count until they are purged**, and their owner can **remove them for
  good now** from Settings (`POST /api/me/storage/purge`): the storage card says how much
  deleted projects hold.
- **The MCP connector's registration** (`/oauth2/register`) gets an hourly limit per
  address on top of the OAuth provider's per-minute ones, so a script cannot fill the
  table of apps.
- **The terms enforced by the API**: on a server with terms, an account that has not
  accepted the current version gets 403 `TERMS_NOT_ACCEPTED` everywhere but the routes
  needed to read and accept them, export its data or delete the account; AI apps over MCP
  are refused too.
- **The quota checked inside the transaction that stores**, which runs alone, so two
  uploads at once cannot both pass.
- **The web app keeps changes it could not send** for these reasons: `ProjectSync` keeps
  the batch on 429, 413 `QUOTA_EXCEEDED` and 403 `TERMS_NOT_ACCEPTED`, says why, and tries
  again later instead of dropping it.

## Follow-ups (out of lot 12)

- **`MAX_USERS` is still counted, then the account created.** Better Auth inserts the user
  itself after our hook; closing the race in SQL would mean a trigger that knows the
  invitations and `ALLOWED_EMAILS`. The sign-up limit per address (10 an hour) bounds a
  burst, and going a few accounts over a cap is not abuse.
- **Rate limits and the write budget live in the API's memory**: they start again when it
  restarts and would not be shared by a second process. One process is what paperclip
  runs (lot 7's follow-up stands).
- **Limits per account on what the server fetches** (source metadata, client documents):
  lot 22, the safe fetch for links.
- **The terms screen offers only "I accept" and "Sign out"** (found during the lot):
  someone who refuses new terms cannot reach Settings to export their data or delete
  their account from the web app, though the API lets them. The screen needs those two
  buttons; it is web work on a screen lot 13 audits anyway.
- **AI apps that registered and were never used stay in the table of apps** (found during
  the lot): the hourly limit bounds how fast they come; removing unused ones after a while
  is a cleanup job for the purge, when the table is seen to grow.
- **A chat answer and its proposals are not counted in the write budget** (found during the
  lot): the AI writes them, at the speed of the person's own key, and they count in the
  quota. Only the question is counted.

## Lot 12: what was verified

- `npm run check` passes: type-check, lint, 316 tests, the build, and the OpenAPI file and
  web types current (`api/openapi.json is current`).
- End-to-end tests (`api/test/public-server.test.ts`, "abuse limits (lot 12)"), each on
  its own server:
  - With `WRITE_MB_PER_HOUR=0.1`, a 100 KB batch passes, the next 60 KB batch answers 429
    `WRITE_LIMIT` with a `Retry-After` over 3,000 s and writes nothing; a 4,000-character
    comment and a large source are refused the same way, a five-character comment still
    fits, and another account has its own hour.
  - With `QUOTA_MB=1`, an account handed a project with a large image (1.2 MB of 1 MB) has
    its board changes and new sources refused with 413 `QUOTA_EXCEEDED`, an editor of its
    project is told the owner's storage is full, deleting the project frees nothing, and
    `POST /api/me/storage/purge` frees it at once: the next change passes.
  - A 3,000-character comment adds 3,000 bytes to `boards`, a source with a 5,000-character
    note at least 5,000 to `documents`.
  - Two 600 KB uploads sent at once under a 1 MB quota: one 201, one 413, one row.
  - On a server with terms, an account that has not accepted them gets 403
    `TERMS_NOT_ACCEPTED` on the projects; `/api/me`, its storage, export and purge,
    `/api/apps`, `/api/config` and the health check answer; accepting opens the rest.
  - The lot 7 quota test now checks that a deleted project still counts (`deleted`,
    `deletedProjects`), that one owner's purge leaves another's alone, and that the
    project's row and image folder are gone after it.
- `api/test/mcp.test.ts`: an AI app connected by an account that has not accepted the
  terms gets 403 with a JSON-RPC error saying to accept them; after accepting, 200.
- `api/src/quota/write-budget.spec.ts`: the sliding hour and its `Retry-After`, a write
  larger than the budget, a failed write not counted, no budget with `0`.
- In Chrome, against the dev server (scratchpad scripts, not committed):
  - Settings shows "1 project you deleted still holds 167 B…" with **Remove them now**;
    the confirmation removes it, the toast says so and the line goes. Looked at on a
    desktop and a phone width.
  - A board change answered 429 `WRITE_LIMIT` (`Retry-After: 3`, injected in the browser)
    stays on screen, the toast says "Not saved yet, kept on this device: …", the header
    shows "Not saved · 1 waiting", and the change reaches the server 3 s later.
- The review (`/code-review medium`) found seven problems, all fixed: the budget counted
  writes that failed (a batch retried after a busy database counted each time); the full
  count held the database's turn inside the storing transaction (now only images,
  documents' files and published pieces are summed there, the text parts just before); a
  usage cached before a commit; a publish over the quota wrote its files before being
  refused; a cached usage written back after it was dropped; buckets that left the hour
  up to a minute early; and freeing one's data or cutting off an AI app blocked by new
  terms.

## Lot 12: what was not verified

- **The registration limit on `/oauth2/register`**: rate limits are off in the tests
  (`PAPERCLIP_TESTING`), as for lot 7's. The rule is in Better Auth's `customRules`, which
  take precedence over the OAuth provider's, per its source.
- **The cost of the counts on a large account**: no account with a long history was
  measured. The storing transaction now sums only a few small tables; `assertRoom` reads
  the full count at most once a minute per owner, outside any transaction.
- **The terms screen appearing in a tab left open when the terms change**: the session
  refetches `/api/me` on `TERMS_NOT_ACCEPTED` (read, not run in a browser).
- **One flaky run**: in the first full run of the lot, the existing AI test "answers one
  question at a time" got 409 twice instead of 200 and 409; it passed in the eight full
  runs after. Not explained.

## Lot 11: the boundary

The design pass, from the two Claude Design artifacts the owner made for paperclip: a design
system ("paper on a desk": tokens, type, components, copy rules) and screens of the board,
a capsule open, Write mode, the library and two phone screens, each in light and dark.
Branch `lot-11-design`.

In:

- **Tokens.** `web/src/styles/tokens.css` takes the design system's names and values:
  colours named as Tailwind v4 namespaces (`--color-canvas`, `--color-ink`, `--color-line`,
  `--color-status-*`, `--color-kind-*`, `--color-mark-*`, `--color-chart-*`, and the new
  people, diff, success and info colours), spacing on a 4px grid named like Tailwind's
  (`--space-6` is 24px), radii, shadows `xs` to `lg`, sizes (`--size-header`, `--size-panel`,
  `--size-column`...), layers (`--z-*`), and the type styles. Every stylesheet is renamed to
  match. A test fails on any retired name.
- **Fonts.** Instrument Sans for the interface, Newsreader for the piece (Write mode, the
  capsule's text, quotes on cards, the published page), served by the app itself and
  preloaded; the published page's Content-Security-Policy allows its own fonts.
- **Light and dark** keep the person's choice in Settings and the system's otherwise, with
  the new values; the browser's theme colour follows.
- **Charts** read their colours from the same tokens, so they follow the theme.
- **Components** restyled as the design system draws them: buttons, fields, segmented
  controls, tabs, toggles, menus, tags, kind badges, status chips, markers, avatars,
  notices, toasts, empty states, dialogs, side panels and bottom sheets, AI suggestions and
  diffs, the sync indicator.
- **Screens** redrawn from the design: the app header (projects, library, friends; on a
  project its breadcrumb, who is here, share), the board's toolbar, topics as columns side
  by side with capsules as cards (kind, status, title, text, cited source, tags, date,
  comments, who has it open), the capsule panel, Write mode (outline, page, settings
  beside it), the library's table and its panel, and the phone layouts (one topic at a
  time, panels as sheets).
- **Copy** where the design system's rules touch what this lot redraws: sentence case,
  verbs that name their result, British spelling.
- From the follow-up lists, the items that waited for this pass: one **Sign in** button for
  an anonymous viewer of a shared link (lot 1), the chat as a **sheet on a phone** (lot 3),
  and the **cited source on a board card** (lot 2).

## Follow-ups (out of lot 11)

- **Tailwind.** The tokens carry Tailwind v4's names, so the design system's theme file
  can replace `tokens.css` later without a rename. Moving every component to utility
  classes is a rewrite no user would see, and not this lot.
- **Write mode's formatting buttons** (bold, italic, link, **Cite**) in the toolbar. The
  blocks take Markdown as typed, and citing goes through the capsule's source; buttons that
  edit the Markdown under the cursor are an editor feature, not a restyle.
- **Write mode's phone bar** (back arrow, the words and save state under the title, a
  section picker, undo and formatting at the bottom). On a phone, the prompts, the export
  and publishing share one **More** menu instead; the rest waits for the formatting
  buttons above.
- **Suggestions shown as a diff** (struck and inserted words). Suggestions show the
  proposed text whole, as before; a word diff needs core code and tests of its own.
- **AI drafting shown in place** (the plum block with its skeleton lines while a pass
  writes an empty block) and the **Write it** button on an empty block. The pass's banner
  says what it is doing; the drafting state per block needs the pass to report per block.
- **The outline lists capsules under each topic**, where the design shows topics only: it
  is where blocks are dragged to reorder, which the design's outline does not do.
- **The library's sort and paging** ("Recently added", "12 of 214, scroll for more"). The
  table shows every source in the order the API sends; a sort control and paging belong
  with lot 21's library work, when libraries are large enough to need them.
- **Dropping files on the library page.** Lot 21 (library intake), with the share target:
  the board's drop stays the way to bring files in.
- **The source panel's "Fix with AI"** as the design's table of fields (now, proposed). The
  proposal keeps lot 3's list of changes, restyled with the tokens.
- **Pages the design did not draw** (sign-in, landing, Friends, Settings, Admin, the
  dialogs) took the new tokens and components but no screen-by-screen pass: there is no
  screen to follow. Worth a look once people use them.
- **The status as a native select** in the capsule panel: the design's chip with a menu
  needs a listbox with keyboard support, which belongs with lot 13's audit.

## Lot 11: what was verified

- `npm run check` passes: type-check, lint, the tests, the build, and the OpenAPI file and
  web types are current.
- **The guard test** (`web/test/styles.test.ts`) passes: no raw colour outside `tokens.css`
  (in stylesheets, and as string literals in components), every `var(--…)` the code reads
  is defined, and none of the retired names comes back. The French test passes: every new
  sentence has its translation and no translation is left over.
- **The real app, driven in headless Chrome** against `npm run dev`, with a project seeded
  through the API (seven capsules of different kinds and statuses, three library sources,
  one cited with a page, one "to check", one waiting for AI), screenshots compared side by
  side with the design's: the board (light, dark, a tablet at 820px, a phone at 390px), a
  capsule open in its panel (light, dark, and as a bottom sheet on a phone), Write mode
  (light, dark, phone), the table view, the projects page (light, dark), Settings, the
  library with a source open in its panel (light, dark, phone). Pages the design did not
  draw were looked at too: the landing page, sign-in (desktop and phone), Friends, Search,
  the project menu and the share dialog.
- **After the review**: adding a topic scrolls the board to its column on a desktop (not to
  the hidden phone tab) and shows it on a phone; the views and undo stay on a phone, on
  the toolbar's second row; Escape closes an open menu without closing the panel under it;
  the chart test gives the axis its own colour and checks it.
- **A published page** read by a stranger loads Newsreader and Instrument Sans from the
  app, under the page's own Content-Security-Policy (`font-src 'self'`), with no console
  error; light, dark and phone.
- Charts take the axis colour from its own token (`axis` in core's chart theme, with the
  chart tests updated).

## Lot 11: what was not verified

- **Firefox and Safari.** Only Chrome drew these screens. `field-sizing: content` (the
  in-place selects sized to their value) is Chrome's; elsewhere they are as wide as their
  longest option, which is only less tidy.
- **A screen reader** on the new header, toolbar, panels and library table: that is lot
  13's audit. The new marks carry a name where they say something (a "to check" flag with
  its note), and the rest are hidden from assistive technology.
- **Fonts offline after an update**: the service worker precaches them, but an installed
  app updating from lot 10 was not tried.
- **The admin page, the other dialogs and the graph maker** were not looked at in this lot:
  they took the new tokens and components with no design to compare with.

## Lot 7: the boundary

Fixed before any code was written. Scope that shows up during the lot goes on the
follow-up list below, not into the diff.

**In:**

- **A storage quota per account** (`QUOTA_MB`, 1,000 by default, `0` for none): images in
  the projects you own, documents in your library, your boards and your published pieces.
  At the quota, new files, projects and publishes are refused with a `QUOTA_EXCEEDED`
  (413) that says what to remove; editing what exists still works. A transferred project
  counts for its new owner (`owner_id`). Settings shows what you use.
- **Limits on sign-ups and the mail they send**: `MAX_USERS` closes open sign-up once the
  server has that many accounts (invited and `ALLOWED_EMAILS` addresses still get in), and
  per-address limits on creating accounts and asking for sign-in links, password resets
  and confirmation emails, so the server cannot be used to mail strangers.
- **Reporting a published page, and removing it**: every published page links to a
  report form in the app (no sign-in needed, limited per address). The operator is
  emailed. They can remove the page (it answers 410 with a short notice, and its owner
  cannot publish it again until the operator restores it), dismiss the report, or
  suspend the account behind it. Publishing to strangers is now on by default
  (`PUBLISHING=off` turns it off).
- **Suspending an account**: its sessions end, it cannot sign in (password, link,
  GitHub, Google or an AI app's token), and its published pages are removed. Lifting the
  suspension lets it sign in again; the pages stay removed until restored one by one.
- **An admin page** for the addresses in `ADMIN_EMAILS` (confirmed addresses only:
  without SMTP, by signing in once with the link printed in the log): the accounts with their storage and projects, the reports, and
  the server's totals and free disk space.
- **Terms of use and a privacy policy**: pages in the app, in English and French, filled
  with the operator's details (`OPERATOR_NAME`, `OPERATOR_EMAIL`), or the operator's own
  pages (`TERMS_URL`, `PRIVACY_URL`). Creating an account says you accept them, and
  everyone accepts once (again when `TERMS_VERSION` changes) before using the app; the
  acceptance is recorded. The built-in text is a starting point, not legal advice.
- **The app's Content-Security-Policy**, set by the web container: scripts, styles and
  connections from the site only, pictures from anywhere over HTTPS (capsules can show
  them), no framing. Checked against the Docker build in a real browser.
- **Behind the owner's reverse proxy**: the web container takes the visitor's address from
  a proxy it is told to trust (`REAL_IP_FROM`), so rate limits apply per visitor.
- **Monitoring**: quiet start-up logs, `LOG_FORMAT=json` for one JSON line per log entry,
  every server error logged with its request, and `/api/health/ready` for an uptime check
  (the database answers and the disk is not full: 503 otherwise). A busy database answers
  503 `DATABASE_BUSY` with `Retry-After`, and the app retries.
- **Backups**: `npm run backup` (in Docker, `node api/dist/backup.js`) copies the database
  safely while the server runs, with the files and the secret, into `BACKUP_DIR`, keeping
  the last `BACKUP_KEEP`; unchanged files are hard links to the previous backup. Restoring
  is documented and tested.
- **Purging deleted projects**: `npm run purge` removes, for good, projects deleted more
  than `PURGE_AFTER_DAYS` (30) ago, with their images and published files. Run by cron,
  like the backups; never on start-up.
- **A deployment guide** (docs/deploy.md): Docker Compose behind an existing Caddy, nginx
  or Traefik, the settings a public server needs, an SMTP provider, cron for backups and
  the purge, off-site copies, uptime checks, upgrades and restores.
- **A landing page** for signed-out visitors: what paperclip is, sign in or create an
  account, the terms, and a link to the source code (`SOURCE_URL`, which the AGPL asks a
  public server to offer).

**Leaves room for:** more than one server (quotas and reports are rows in the database,
not memory); an external error-reporting service (errors go through one logger); emailing
friend requests (the per-address mail limits exist); per-account limits on AI use, should
the server ever pay for it.

## Follow-ups (out of lot 7)

Known gaps. Each one is a decision, not an oversight.

- **Deploying it on the owner's server**: the code, the images and the guide are ready;
  running it on that machine needs the owner's go-ahead and access, and is not done in
  this lot.
- **More than one server, Postgres, a shared event bus** (in the brainstorm): one machine
  is enough until it is not.
- **A desktop app (Tauri)** (in the brainstorm, not in the row).
- **An external error-reporting service** (Sentry and the like): errors are logged as
  JSON, which any log collector reads; a service is one more account and one more place
  personal data goes.
- **Emailing friend requests** (lot 5's follow-up): the request still waits in the app.
- **Limits on what the server fetches for people** (source metadata, MCP client
  documents): those fetches refuse private addresses already; rate limits per account
  are left until they are seen being abused.
- **Deleted projects are not counted in the quota** (found during the lot): nobody can open
  them, and counting them would make deleting useless for freeing space. Someone can
  fill their quota, delete, and fill it again, until the purge (30 days) catches up. The
  admin page shows the projects waiting for it. A real need would count them, or purge
  sooner.
- **AI chat, comments and source metadata are not counted** (found during the lot): text
  rows, small next to images and documents, and the board already has its own limit.
  Counted if they are ever seen to matter.
- **The terms are enforced by the web app, not the API** (found during the lot): the API
  and AI apps still answer an account that has not accepted the current terms, such as
  one made by calling the sign-up route directly, until it opens the app. The app asks
  before anything else, and records the answer. Refusing in the API would need every
  route, MCP included, to check a row.
- **Rate limits live in the API's memory** (found during the lot): reports, sign-ups and
  emails per address start again when the API restarts, and would not be shared by a
  second process. One process is what paperclip runs; a shared limiter comes with more
  than one server.
- **The quota and `MAX_USERS` are checked, then stored** (found by the review): uploads or
  sign-ups at the same moment can each pass and go a little over, by what they add
  together. A guarded insert would close it; the size limits already bound a burst, and a
  quota is against slow abuse.
- **`REAL_IP_FROM` takes one address or network** (found during the lot): nginx needs one
  `set_real_ip_from` line per range, and the template has one. Enough for one proxy in
  front; a CDN with many ranges would need the template changed.

## Lot 7: what was verified

- `npm run check` passes: type-check, lint, 303 tests (15 new in
  `api/test/public-server.test.ts`), the production build, and the OpenAPI file and web
  types are current.
- **The API** (`api/test/public-server.test.ts`):
  - The quota counts images, documents, boards with their history and published pieces by
    owner; refuses an image, a document, an editor's image in someone else's project (in
    the owner's words) and an import into a new project over it, storing nothing; follows
    a transferred project; stops counting a deleted project, and an unpublished piece's
    files. `QUOTA_MB=0` has none.
  - `MAX_USERS` closes sign-up, except for invited addresses. The mail limits: 3 an hour
    per visitor and address, 20 in all, an hour later again; none with emails printed in
    the terminal.
  - Reports: validated, limited to 5 an hour per address, emailed to the operator, listed
    for the admin only (401, then `ADMIN_ONLY`). Removing a page: 410 with a notice,
    `PAGE_REMOVED` on publishing, the report closed; restoring brings it back. A friends'
    page cannot be reported by someone who cannot read it, leaves the friend's list once
    removed, and tells the stranger nothing (404).
  - Suspension: sessions gone, sign-in refused, pages removed; not yourself, nor by
    someone who is not admin; lifting it lets the account sign in, pages still removed.
  - An `ADMIN_EMAILS` address is not admin until confirmed, even without SMTP; a sign-in
    link confirms it. The admin overview's counts, storage and limits.
  - Terms: none asked without an operator; accepting records the current version only;
    a new `TERMS_VERSION` asks again.
  - `/api/health/ready`; `SQLITE_BUSY` answered 503 `DATABASE_BUSY` with `Retry-After`.
  - A backup while the server runs, the second one linking the unchanged file, `BACKUP_KEEP`
    respected, and a restore with `--replace` into a working server, the old data moved
    aside. The purge keeps a project deleted 20 days ago, removes it at 40 with its rows and
    images, leaves a live one, and sweeps a folder no row points to unless it changed in
    the last hour.
- **The three commands for real** (`npm run backup`, `restore`, `purge` on a scratch
  `DATA_DIR`, and again inside the Docker build with `docker compose exec` and `run`): two
  backups, the second linking the unchanged image; restore refused without `--replace`,
  then the current data moved aside and the API started on the restored data; the purge
  swept an orphan folder.
- **The Docker build** (`docker compose up --build`, on another port): the app's
  Content-Security-Policy header, `X-Frame-Options`, `/api/health/ready`, a one-line
  start-up, and JSON log lines with `LOG_FORMAT=json`.
- **In Chrome** (headless, against the Docker build, 10 checks): the landing page (desktop
  and phone) and the built-in terms filled with the operator and the quota; sign-up
  refused without the terms box, then accepted and recorded; not admin until the sign-in
  link printed in the API's JSON log confirms the address; an account made through the
  API meets the terms gate; the quota's 413 and the storage meter in Settings; "Report this
  page" from a published page, the form asking for a reason; the admin removes the page
  (410 with its notice, the owner's publish dialog says why), restores it, and suspends
  the owner (signed out, sign-in refused, page removed); someone else on `/admin` is told
  it is the operator's, and the API refuses. No Content-Security-Policy violation was
  reported on any of these pages, the board and the write view included.
- `/code-review` (medium) found four bugs and four smaller issues, all fixed or settled:
  unpublishing did not free the piece's storage; the per-address mail limit let anyone
  keep a person from their own sign-in link (now per visitor as well, and only with real
  email); a removed friends' page, and reports of one, told strangers it existed; without
  SMTP, whoever signed up first with an `ADMIN_EMAILS` address was admin; an import into
  a new project counted as nothing; raw pixel spacing in the new styles. The check-then-
  store race of the quota and `MAX_USERS` is accepted and listed above, and a suspended
  account's open live stream carries no content (documented).
- After the review, three visual fixes from the screenshots: link-buttons no longer
  underlined, the landing page's four points in two columns, and sizes in GB past 1 GB.

## Lot 7: what was not verified

- **Deploying it on the owner's server**, behind a real HTTPS proxy: not done (it waits
  for the go-ahead). So `REAL_IP_FROM` was never exercised with a proxy in front: the
  browser reached the container directly. The Caddy and nginx snippets in docs/deploy.md
  were written, not run.
- **Real email**: the reports' email to the operator and the mail limits were checked with
  printed emails and a unit test of the policy, not through an SMTP provider.
- **Cron and off-site copies**: the crontab lines, the `docker-compose.override.yml` for
  `BACKUP_DIR` on a host folder (and its uid), restic, rclone and `rsync -H` were not run.
- **A busy database for real**: the 503 is tested from a built `SQLITE_BUSY` error, and the
  web app's retry by reading it, not by holding a lock on a running server.
- **The French legal texts and the admin page in French**: checked by the i18n guardrail,
  not opened on screen. Neither text was read by a lawyer: docs/deploy.md says they are a
  starting point.
- **Large servers**: the admin page and the quota's `sum()` queries were tried with a few
  accounts, not thousands.
- **Some refusals were read in the code, not tested**: an AI app's token for a suspended
  account (the `not exists` in `GetAppUserQuery`), a removed page's pictures (404 from
  `GetPublishedFileQuery`), and suspending another `ADMIN_EMAILS` address.

## Lot 6: the boundary

Fixed before any code was written. Scope that shows up during the lot goes on the
follow-up list below, not into the diff.

**In:**

- **Undo and redo** of your own changes to a board, in this tab: buttons in the toolbar,
  and Ctrl or ⌘+Z, Shift+Ctrl or ⌘+Z (and Ctrl+Y). Each undo is a new change computed by
  core from the board as it was (an edit puts the old values back, a move moves back, a
  delete restores to the same place, an add goes to the trash), so it syncs, logs and
  merges like any other change; one that no longer applies (someone deleted the capsule)
  says so and is dropped. Text being typed keeps the browser's own undo.
- **Views of the same board**: **List** (capsules by topic, one line each), **Table**
  (one row per capsule, sorted by any column) and **Timeline** (capsules with a date, in
  order), beside **Board** and **Write**, with the same search and filters, kept in the
  address. A capsule gets an optional **date** (a year, a month or a day) for it.
- **Tags on capsules**: added in the capsule form, shown on cards and in the views,
  searched, and a tag filter. **Search across all your projects**: a search page that
  finds capsules by words or `#tag` in every project you are a member of, and opens one.
- **Languages**:
  - **The interface in English or French**, chosen in Settings, by default the browser's.
  - **A piece's language** in the writing settings (English, French, German, Spanish,
    Italian, Dutch, Portuguese). It is used for the published page (`lang`, and its own
    words in English or French), the exports, the numbers and dates of new charts, and
    what the AI is asked to write in. A new project takes the interface's language.

**Leaves room for:** more interface languages (one dictionary file each, checked by a
test); undo across tabs and devices (inverses are plain changes, computed by core);
the read-only public board page (the list and table views render without editing).

## Follow-ups (out of lot 6)

Known gaps. Each one is a decision, not an oversight.

- **A command palette and more shortcuts** (in the brainstorm, not in the row): undo and
  redo come first; a palette needs every action named, which the translation pass does.
- **Bulk edit, duplicating and archiving projects, the accessibility pass, a read-only
  public page for a finished board** (in the brainstorm, not in the row).
- **Undo of what is not a board change**: renaming the project, sharing, sources, comments
  and publishing are not operations, so undo does not reach them.
- **Messages from the server stay in English** (found during the lot): API errors, the
  checks core runs on a change ("There is no 2023-02-30."), AI errors and emails. The
  server does not know the reader's language; translating them means error codes with
  parameters on the wire, or a language on the account. A lot of its own. The same holds
  for the lines of a project's activity, which the server writes, and for a capsule's
  history notes ("Moved to …"), which core stores on the board in English.
- **The piece's own words in German, Spanish, Italian, Dutch and Portuguese** (found during
  the lot): the published page and the exports write "Notes", "References" and the dates
  in English for them; only English and French have their words (`pieceTerms` in core,
  one entry per language). The same goes for a new project's starting topics, French only.
  And in every piece, the few words an export writes on its own (a missing figure's
  reason, "The chart cannot be drawn.", and the link texts "Picture:" and "The data") are
  English: they belong in `pieceTerms` too.
- **The words inside a citation** ("accessed" before a date) stay English in a French
  piece: citation styles have their own conventions per language, worth doing with the
  styles themselves.
- **Tags and dates in the import format** ([docs/import-format.md](docs/import-format.md)):
  a chatbot's capsules take neither yet, so its prompts do not ask for them. A board file
  (an export) keeps both. Worth adding with the prompts, when the timeline is in use.
- **Choosing English for a board from before lot 6** (found in review): such a board has no
  language until one is chosen (its AI follows the material), but its writing settings
  show English, so picking English there changes nothing. Choosing another language and
  then English works. A "the material's language" option would say it plainly.
- **More interface languages**: one dictionary file each in `web/src/i18n/`, checked by the
  same test; none was asked for yet.
- **The Word export declares no language** (found during the lot), so Word checks the
  spelling in its own default language. The `docx` library takes one per run of text.

## Lot 6: what was verified

- `npm run check` passes: type-check, lint, 288 tests (36 new: core's undo, search,
  tags and dates, the piece's language, French topics and imports; the API's search,
  languages and French pages; the web app's French guardrail), the production build, and
  the OpenAPI file and web types are current.
- **Core** (`core/test/undo.test.ts` and others):
  - Each kind of change, undone, gives the board back as it was, and redone gives it as
    after: edits with fields that were absent (a chart, an AI request, tags, a date) or
    removed, text that marks a capsule written, moves within and across topics, a delete
    from the middle, an add (to the trash), a topic renamed, moved, added and deleted
    (back in its place), and the writing settings. A change that changed nothing has no
    undo; one whose capsule someone deleted meanwhile is refused with the reason.
  - A board from before lot 6 keeps no language when another setting changes, is undone,
    or is imported; choosing one, English included, sets it.
  - Tags are cleaned (a leading `#`, duplicates in any case, 40 characters, 20 tags) and
    dates are a year, a month or a real day. A board file keeps both, and drops one that
    does not read with a warning. Search matches every word and every `#tag` by its
    start, with or without accents.
  - Every preset's topics, and the inbox, have their French; other languages keep English.
- **The API** (`api/test/comfort.test.ts`, 6 tests): tags and a date over the ops route;
  the search across projects (only your live projects, words and `#tags`, a capsule found
  by the title or authors of the source it cites, plain-text snippets, 100 hits and
  `more`, 401 signed out, a project you join appears and a deleted one goes); a new
  project's language and French topics, none chosen without a known one; a French piece
  published as a French page (`lang="fr"`, its own words) and its friends' sign-in page
  in French.
- **The French interface** (`web/test/i18n.test.ts`): the app parsed with the TypeScript
  parser has no English left on screen outside `t()`, every key (about 1,250 lines) has its
  French, no French line is unused, placeholders match, the parts agree, and French
  punctuation has its no-break spaces.
- **In Chrome** (headless, against `npm run dev`; two scenarios, 10 checks):
  - Tags and a date in the capsule form and on the card. Undo and redo by the toolbar and
    by Ctrl+Z and Ctrl+Shift+Z for an add, an edit and a delete, the labels naming the
    change, and the server's board agreeing.
  - The tag chips filter the board and `#hous` finds the `#housing` capsules. The list,
    the table sorted by date both ways (undated last) and the timeline by year, with the
    count of undated capsules; a timeline item opens its capsule; the view is in the
    address.
  - The search page finds `#housing` in two projects, and a hit opens its capsule in its
    project.
  - The piece's language saved from the writing settings. Settings switches the interface
    to French; a project made in French has French topics; the board, panel, form, undo
    label, the four views, search (« 1 capsule trouvée. »), the library, friends and
    settings pages show no English left. Screenshots: board, panel, list, table,
    timeline (and on a phone), search, write view, library, friends, settings.
- `/code-review` (medium) found four bugs and four smaller issues, all fixed: undoing a
  chart or an AI request that was added failed; an older board, or one imported from an
  older file, got English as its language on any settings change, which turned its AI to
  English; the search across projects ignored the cited source a board's search box
  uses; the redo list had no cap; an empty topic edit made an undo step; Ctrl+Z worked
  under a dialog or an open capsule form; snippets showed raw Markdown.

## Lot 6: what was not verified

- **The other piece languages' pages**: German, Spanish, Italian, Dutch and Portuguese
  pieces were checked only for `lang` and the AI's instruction, since their pages use the
  English words (a follow-up).
- **The French published page in a browser**: checked over HTTP by its HTML (`lang`, its
  words, the sign-in page), not opened in Chrome.
- **The French exports**: the Word, PDF and Markdown headings come from `pieceTerms` like
  the page, but no French export was opened.
- **Every French screen**: the scenario visited the main ones; the dialogs (sharing,
  publishing, import, the graph maker, AI settings) were checked by the guardrail and by
  reading the dictionaries, not on screen.
- **Undo with several people editing at once**: an undo racing someone else's change was
  tested in core, not with two browsers.
- **Search with many projects**: it reads every board whole; tried with a handful.
- **Docker**: nothing changed in the containers or the proxy, and they were not rebuilt.

## Lot 5: the boundary

Fixed before any code was written. Scope that shows up during the lot goes on the
follow-up list below, not into the diff.

**In:**

- **Friends.** Friendship is mutual: you send a request by email address, or to someone
  you already share a project with, and they accept or decline it. The answer never says
  whether an address has an account; a request to an address with no account waits until
  one signs up with it. Either side can cancel a request or end a friendship.
- **Friends' libraries.** The library shows your own sources by default; a switch shows
  all (yours and your friends'), or one friend's. A friend sees your sources except the
  ones marked *Hide from friends*, and never your notes, your "to check" notes or your
  documents. **Add to my library** copies a friend's source into yours, noting whose it
  was; only then can you cite it, as with any source.
- **Shared articles.** Publishing gets a third audience, *friends*: the same page and
  snapshot as lot 9, readable only by your friends, signed in, with you named as the
  author. It works with `PUBLISHING` off, since nothing reaches strangers. Your friends
  find it in a list of the articles their friends shared.
- **Comments on capsules**, which are also the blocks of redact mode: editors and the
  owner write them, everyone with access reads them; the author edits or deletes theirs,
  the owner deletes any, an editor resolves or reopens a thread. A count on the card and
  on the block; live on every open board.
- **Presence**: who else has the board open, and which capsule each has open, live and
  in memory, signed-in people only.
- **Activity**: a project's recent history, newest first: who changed what on the board
  (grouped by person and time), comments, who joined, publishing.
- **Ownership transfer**: the owner makes another member the owner, and becomes an
  editor. The published piece goes with the project.

**Leaves room for:** a commenter role and @mentions (comments store their author and
capsule; the role is one more rank); email notifications (the activity is computed from
rows that keep their author and time); lot 7's quotas (a transfer moves a project's
images to the new owner's account by `owner_id` only).

## Follow-ups (out of lot 5)

Known gaps. Each one is a decision, not an oversight.

- **A commenter role** (in the brainstorm, not in the row): three tables check their role
  against a fixed list (`project_member`, `share_link`, `project_invite`), and SQLite
  changes a check only by rebuilding the table, with the foreign keys between them. Worth
  a lot of its own; until then viewers read comments and editors write them.
- **@mentions** (in the brainstorm, not in the row): they matter with notifications.
- **Email notifications** (in the brainstorm, not in the row): email delivery to strangers
  is lot 7's; the in-app activity comes first.
- **Editors managing sharing** and **live co-editing of drafts** (in the brainstorm, not in
  the row).
- **Emailing a friend request**: sending mail to any address on request is a spam vector
  until lot 7's limits; the request waits in the app.
- **The account export carries no friends, requests or comments** (found during the lot):
  its format is the one imports read back ([docs/import-format.md](docs/import-format.md)),
  and friendships and comments are not something an import could recreate. Worth adding
  as a separate, read-only part of the export when someone asks for it.
- **A deleted account's comments go with it**, in other people's projects too (found
  during the lot): the comment row needs its author. Keeping them as "a former member"
  needs a nullable author, which a later lot can add with the commenter role's rebuild.

## Lot 5: what was verified

- `npm run check` passes: type-check, lint, 252 tests (15 new), the production build, and
  the OpenAPI file and web types are current.
- **The API** (`api/test/together.test.ts`, 15 tests):
  - A request by address answers the same whether the address has an account, and waits
    for one to sign up. Requests crossing make a friendship. Your own address, a bad one,
    and asking twice are handled. A co-member is suggested and asked by id without their
    address. Declining, cancelling and unfriending work.
  - The service refuses a request from an unconfirmed address when the server sends email.
    It was checked on the service with an SMTP setting, since the tests send no email.
  - A friend's library leaves out hidden sources, notes, check notes and documents.
    Copying one strips them and notes whose it was. A second copy, and a source you
    already have by DOI, come back as reused (200). A stranger's or a hidden source is
    404. Unfriending empties the list.
  - A piece for friends publishes with `PUBLISHING` off, while a link piece is refused.
    A friend reads it with the byline, `private, no-cache` and `noindex`. Signed out, the
    answer is 401 with a sign-in link that comes back. A stranger signed in gets 404. A
    project member who is not a friend reads it while a member, and gets 404 once
    removed. Taken down, it is 410, even signed out.
  - The friends' articles list holds it, then loses it once unfriended.
  - Comments: viewers read and cannot write. The author edits, others get `NOT_AUTHOR`.
    An editor resolves. The author or the owner deletes. Empty, too long and unknown
    capsules are refused. Each change sends `comments` on the live stream.
  - Presence over real Server-Sent Events: `hello`, `presence` with two people on their
    capsule, one entry per person with two tabs, and the list shrinks when a stream closes.
  - Activity groups the board changes and lists the comment, who joined and the
    publication. After a transfer it still leaves out the creator and shows the new
    owner's joining.
  - Transfer: owner only, not to yourself, members only. Roles swap. The publication's
    owner follows, its page names the new owner, and the old owner can no longer delete.
- **In a browser** (headless Chrome against `npm run dev`, two accounts in separate
  contexts, `PUBLISHING` off, 8 checks):
  - Friends: a request by address, the header badge, and accepting.
  - Libraries: a friend's library through the empty library's new **Your friends'
    sources** button (the run found the empty state hid the switch). The hidden source
    is absent. **Add to my library**, then **In your library**, and the "From … library"
    pill.
  - On the board: the other person's avatar in the header, and their initials on the card
    they opened. A comment arrives live in the other's open panel and on the card count
    (Markdown rendered). Resolving it clears the count on both sides.
  - The Activity dialog.
  - Publishing for friends, with link and public greyed out. The friend reads it with
    "By Ada Lovelace" and finds it under **Shared by your friends**. Signed out, the page
    asks to sign in.
  - **Make Bob the owner** in the share dialog: Ada loses Share, and Bob is the owner.
  - The Friends page at phone width without sideways scroll, and the panel's comments in
    the dark theme (screenshots looked at).
- **Review** (`/code-review`): fixed four findings and three nits.
  - A publish racing a transfer could leave the piece with the old owner. The owner is now
    checked again in the publish transaction, and the move copies the project's owner.
  - An unconfirmed address could send requests.
  - Accepting a request could leave your own request to the same person, by address,
    behind.
  - Members who are not the author's friends could not open a friends piece the app shows
    them.
  - Nits: activity after a transfer, the sign-in page for a piece already gone, and the
    author's name falling back to their address like elsewhere. Presence no longer shows
    part of a nameless member's address to link visitors.
  - Found while documenting: the friends' library is read in one joined query, because a
    list of ids hit SQLite's expression depth with large libraries.

## Lot 5: what was not verified

- **With email on** (`SMTP_URL`): the confirmed-address rules for asking and for matching
  a request were checked on the service and by reading, not through a server sending mail.
- **Docker**: lot 5 adds no proxy route (everything is under `/api`, and the stream
  already went through nginx), but the containers were not rebuilt for this lot.
- **Presence on real devices and networks**: phones going to sleep, a proxy that buffers
  streams. A stream that drops leaves at once, and the reconnection's `hello` resends the
  focus; only tried on localhost.
- **Many people**: presence shows five avatars and the activity reads the last 3,000
  board changes; neither was tried with more than three accounts.
- **Two API processes**: presence lives in one process's memory, like the live events
  (lot 7).

## Lot 9: the boundary

Fixed before any code was written. Scope that shows up during the lot goes on the
follow-up list below, not into the diff.

**In:**

- **Publish from redact mode**: the project's owner publishes the piece at a link that
  never changes, `/a/<id>-<slug>`, readable without an account. The id is random and long
  enough not to be guessed.
- **A snapshot**: publishing freezes the text, the citations, the pictures and what the
  charts draw. Editing the project changes nothing online until **Republish**, which keeps
  the link; the page says when it was last updated, and the dialog says when the board
  changed since.
- **Only what the charts draw goes public**: for each chart, the table after its steps,
  with only the columns its roles use (never the uploaded file), and a still picture.
  Pictures the piece shows are copied into the snapshot, so they stay as published.
- **A page made for reading**: plain HTML rendered by the server from core's Markdown tree
  (no HTML from authors), the same sections, notes, references and annex as the exports,
  light and dark, readable without JavaScript. Each chart shows its still picture, then
  becomes interactive (tooltips, legend, zoom) as it scrolls into view, drawn by core's
  `drawChart` from its settings. Title, description and first picture for link previews.
- **Who can read it**: *anyone with the link* (the default, not indexed by search engines)
  or *public* (indexed). Lot 5's *friends* audience is left room for.
- **Unpublish**: the link answers that the page is gone (410), its snapshot and pictures
  deleted; publishing again brings back the same link. A deleted project's page is gone
  too.
- **Before publishing**, the dialog lists the cited sources marked *Hide from friends*,
  since a published page shows every citation it uses.
- **Safe to show strangers**: a strict Content-Security-Policy on published pages (scripts
  and styles only from the site, no inline script), every value escaped, links only to
  http, https and mailto. Publishing is off unless the operator turns it on
  (`PUBLISHING=on`), because on a server open to strangers lot 7's abuse reports and
  removal must come first; a self-hoster can turn it on now.

**Leaves room for:** lot 5 (the *friends* audience on the same page and snapshot); lot 7
(abuse reports and removal by the operator, the app's own CSP); embeds and charts that
follow the text (the snapshot keeps each chart's settings and table by block).

## Follow-ups (out of lot 9)

Known gaps. Each one is a decision, not an oversight.

- **Embedding one chart elsewhere** (in the brainstorm, not in the lot's row). It needs its
  own route that allows framing while every other response forbids it.
- **Letting readers download a chart's data** (in the brainstorm, not in the row): the
  table is in the page already, so it is a button and a setting per chart.
- **Charts that follow the text, numbers linked to the chart, a view count, an RSS feed**:
  candidates in the brainstorm, not in the row.
- **The page's language** (`<html lang>`): a piece has none yet. It comes with lot 6's
  languages; until then screen readers use their own default.
- **A byline**: the page names no author, so nothing about a person is published that the
  text does not say. An opt-in byline is a setting for later.
- **Pictures from other sites are links, not images**: copying them at publish time
  means fetching arbitrary addresses from the server, which wants lot 7's outbound limits.
- **A piece with many large charts can exceed the 10 MB body limit** of one publish (the
  stills are PNGs in the JSON body). The browser keeps under 9 MB by leaving out the
  largest stills first, and says so; past that it asks to filter the largest tables.
  Sending the stills apart is worth it only if real pieces hit it.
- **One publish at a time per project is an in-memory lock**, like the AI's: right for one
  API process (see "Limits of this design" in docs/architecture.md), with the guarded
  `WHERE` as the backstop.
- **A reader with a version two publishes old open** loses its pictures: only the current
  and the previous version's files are kept. Keeping them by age instead of by count is
  cheap if it shows up.

## Lot 9: what was verified

- `npm run check` passes: type-check, lint, 237 tests (15 new), the production build, and
  the OpenAPI file and web types are current.
- **The snapshot** (`core/test/publishing.test.ts`, 7 tests): the columns each chart kind
  draws, a table checked and cut to them (names, types, row length, numbers, dates, long
  text), the piece described and slugged, the snapshot's sections, notes, references and
  annex, a podcast's timed headings, and the reading time.
- **The API** (`api/test/publishing.test.ts`, 8 tests): the config flag; only the owner
  publishes, members see the status without the private sources; a bad audience, a
  missing or older `boardVersion`, a still that is not a PNG and a bad table are refused;
  the page escaped (a `<script>` in the text stays text), Markdown rendered, links marked,
  notes linked both ways, the data island with only the drawn columns and `<` escaped,
  the still and the copied picture served, a picture on another site a link; `stale`
  after an edit and after a rename; republishing at the same address with the audience
  changed and `noindex` gone; the previous version's files still served, the one before
  removed; unpublishing answers 410, removes the files and returns the private sources,
  and republishing keeps the address; a deleted project's page answers 410; deleting the
  account removes the published files; with publishing off nothing is served or
  published.
- **In Chrome, against `npm run dev`** (a scripted run over the DevTools protocol, 7
  checks): the owner publishes from Write, warned about a source marked *Hide from
  friends*; the page reads as text, with its meta description, `noindex` and `og:image`;
  the chart turns interactive (the still hidden, a styled tooltip) and its island has no
  unused column; the copied picture shows, the outside one is a link; light, dark and
  phone width without sideways scroll and with no console error; an editor sees the
  address without Publish, Unpublish or the private sources; after an edit the owner sees
  **Published · changed**, publishes again once the status is fresh, and the reader gets
  version 2 at the same address; Unpublish makes the address answer 410 with a page that
  says so.
- **In Docker** (`docker compose up --build` with `PUBLISHING=on`, before the review fixes,
  which changed neither nginx nor the reader's build): the same 7 checks through nginx;
  the strict Content-Security-Policy header with no violation in the console; `/reader/`
  served with `no-cache`; a `POST` to `/a/` refused with 403.

## Lot 9: what was not verified

- **Link previews in real chat apps and social networks**: the meta tags were checked,
  not what a chat app shows.
- **Behind a real HTTPS proxy**, and on a real domain: only `localhost`.
- **Safari and Firefox** reading a page, in particular `style-src-attr` (the charts'
  tooltips); Safari has supported it since 15.4, but no page was opened there.
- **The browser's limits** (a chart over 5,000 rows, more than 60 charts, a body over
  9 MB dropping the stills): written and type-checked, not exercised in a browser.
- **Unpublishing with publishing turned off later**: the API allows it (the command does
  not check the flag) and the dialog offers it to the owner, but no run turned the flag off
  over a published piece.
- **Two API processes**: the one-publish-at-a-time lock is in memory (see the follow-ups).
- **Screen readers** on the published page.

## Lot 4: the boundary

Fixed before any code was written. Scope that shows up during the lot goes on the
follow-up list below, not into the diff.

**In:**

- **A written text on every capsule** (`text`), in a small Markdown (paragraphs,
  emphasis, links, quotes, lists), changed by `updateCapsule` like any field, so it syncs,
  works offline and has history. Edits by one person a few minutes apart make one history
  line, not one per pause. A capsule that gets text becomes *written* by itself.
- **Redact mode**, a second view of the project beside the board: on the left the capsules
  in board order, grouped by topic; on the right the running text, one block per capsule
  under its topic's heading. Both are the same data: typing on the right changes the
  capsule's text, moving a capsule on either side moves its block. Blocks move whole, by a
  handle. A capsule with no text shows as an empty block; a picture shows its image and a
  chart is drawn, interactive, between the paragraphs. Word counts per topic and for the
  piece. Block actions on hover: split in two (a new capsule after it, copying the source,
  kind, status and topic), open the capsule, and draft it with AI. People who can only view
  read the text, rendered.
- **Drafts with AI**, on the person's AI from lot 3: draft a section (a topic's capsules)
  or the whole piece (topic by topic, in order, stoppable). Each block arrives as a
  suggestion to accept, edit or reject; nothing is written until accepted. The AI gets the
  capsules' material and the sources they cite; a block keeps its capsule's citation.
- **Prompts**: built-in ones (a section draft, an introduction, a conclusion, a shorter
  version, a change of tone, a check that every claim has a source, an outline) and your
  own, with variables (`{{topic}}`, `{{capsules}}`, `{{sources}}`, `{{style}}`,
  `{{length}}`, `{{text}}`), private or shared with a project. A prompt runs on a block, a
  topic or the piece, and answers block texts or "to check" notes as suggestions; an
  outline prompt goes to the project chat, which proposes board changes as in lot 3.
- **Writing settings per project**, in the board (a new op), so they sync and travel in an
  export: the preset, the citation style (notes, author and year, or numbered), a few
  lines on style (voice, audience, language) and a target length, fed to every prompt.
- **Presets, each with its export mode**: article (footnotes, Markdown or Word),
  investigation (long form with an annex of sources), thesis chapter (numbered sections,
  author and year, a bibliography), podcast episode (a script with segments, timings and
  quotes to read out, then show notes with links) and grant proposal (its required
  sections). A preset sets a new project's starting topics, and the export of any project.
- **Export of the piece**: Markdown (a `.zip` with each chart's picture and CSV when there
  are charts), Word (`.docx`) and PDF (a print view saved by the browser), with each
  block's citation as a note or in the text, and a bibliography in the chosen style.
  Charts are still pictures with their source line, drawn from the same settings.

**Leaves room for:** lot 9 (the piece is blocks of Markdown rendered through an allow list,
so a published page renders the same blocks; charts draw from their settings anywhere);
lot 5 (who is editing a block, comments on blocks); lot 6 (a project's language).

## Follow-ups (out of lot 4)

Known gaps. Each one is a decision, not an oversight.

- **Versions of a block's text**, to compare and restore. Not in the lot's row; the history
  says when the text changed and who changed it, not what it was.
- **Two people typing in one block** keep the last whole value, as every field does.
  Real co-editing needs a CRDT (such as Yjs), and showing who is editing needs lot 5's
  presence.
- **Rich-text editing.** A block is a Markdown textarea with the rendered text for
  viewers. A WYSIWYG editor is a dependency and a design pass of its own, and the
  Markdown tree it would write is already the format.
- **Word limits per section** (grant proposals). The piece has one target length; limits
  per topic need a field on topics, and no one has asked yet.
- **The capsule kinds a preset leans on** (in the brainstorm's preset idea): a preset sets
  topics, citations and exports; suggesting kinds changes the capsule form, not writing.
- **Merging a block with the next one.** Split is in; merge has to decide what happens to
  the second capsule's source, history and status, which needs its own design.
- **Several sources in one block.** A capsule cites one source, so a block has one
  citation. Citing more needs inline citation marks in the text, a format decision.
- **Suggestions kept across a reload.** They live in the page; saving them means a table
  and a lifetime, and accepting one is already instant.
- **Notes at the foot of a printed page.** Browsers do not lay out footnotes; the print
  view puts notes at the end. Word gets real footnotes. A paged-media renderer on the
  server would do it, with lot 9's server drawing.
- **Charts drawn on the server.** Exports draw them in the browser (decided); lot 9's
  published pages need server drawing anyway, and exports can move then.
- **Authors that are organisations** ("World Bank") are cut to their last word in an
  author-and-year citation, as in the library's author line. Writing them "World Bank,"
  keeps them whole; a proper field for corporate authors belongs to the source form.
- **A chat prompt longer than a chat message** (8,000 characters) is cut when it fills the
  chat box. The built-in outline prompt is short; a long custom one shows cut in the box
  before it is sent.

## Lot 4: what was verified

- `npm run check` passes: type-check, lint, 222 tests (34 new), the production build, and
  the OpenAPI file and web types are current.
- **The text format** (`core/test/markdown.test.ts`, 6 tests): paragraphs, emphasis and
  strong (nested, and `_` only at word edges), links only to http, https and mailto (a
  `javascript:` link stays text), bare links without their trailing punctuation, quotes,
  lists, small headings, escapes, and words counted in any script.
- **The piece** (`core/test/writing.test.ts`, 12 tests): settings on a board from before
  lot 4, each preset's export mode and topics; notes and references, and a title with
  Markdown marks kept as written; the piece in board order without Unsorted, numbered
  sections, citations only on blocks with words, author-and-year marks with family names,
  numbers in order of first citation, references sorted without a locale, an annex with
  the sections citing each source, script timings and quotes to read out, a figure with
  its source as a caption and no citation, and no block for a picture never uploaded;
  references listed whenever the text carries marks, whatever the preset, sorted by
  family name; and the editor numbering citations as the export does.
- **Prompts** (`core/test/prompts.test.ts`, 5 tests): `cleanPrompt`'s refusals, the
  capsules a block, a section or the piece covers, every variable filled from the board,
  an unknown variable left as written, `{{toString}}` not read from the prototype, and
  every built-in prompt valid and using only variables paperclip fills.
- **Text on a capsule** (`core/test/ops.test.ts`, 4 tests, and one in `importer.test.ts`):
  an empty text removes the field and the op replays to the same board, *written* set once when text arrives
  (not over a status sent with it), edits by one person within ten minutes one history
  line, `updateWriting` checked and a no-op when nothing changes, and an import keeping
  text and writing settings and dropping bad settings with a warning.
- **The API** (`api/test/writing.test.ts`, 6 tests, against a fake provider): a project
  from a preset gets its topics and settings; a prompt stays private until shared, only
  its owner changes it, a viewer cannot share into a project and a stranger sees nothing;
  a section draft returns suggestions in board order, drops answers for capsules not asked
  about and duplicates, and changes nothing on the board; the AI is sent the section's
  capsules with their ids and the project's style; a custom check prompt with `ask`; the
  chat's `read_capsules` giving a capsule's whole text, which the outline cuts; and the
  refusals (a viewer, a chat prompt, the wrong scope, an empty section, an unknown
  block or prompt, no AI connected, an empty answer).
- **In a browser** (headless Chrome against `npm run dev`, a fresh data folder, a fake
  OpenAI-compatible AI on Ollama's address), 18 checks:
  - **Write** opens at `?view=write` with six sections, the Unsorted capsule left out and
    counted, a chart drawn and an uploaded picture shown between the blocks, and the
    quote's note "Note 1: Hannah Arendt, The Human Condition, …, p. 12.";
  - typing saves the text after a pause and the capsule becomes *written*, with one
    history line;
  - **Draft** on a section gives two suggestions and changes nothing until **Accept
    all**; **Check the sources** on a block proposes a claim, and accepting it marks the
    capsule;
  - **Split** at the cursor keeps the first half in the block, even once it is left, and
    makes the second half a new capsule after it, of the same kind and section;
  - a block clicked into and left without typing keeps a newer text that arrived from
    elsewhere meanwhile, and shows it;
  - **Move up**, and a drag by the handle into another section, move the capsule;
  - **Settings** to author and year shows "(Arendt 1958, p. 12)" and the target "of
    400";
  - a prompt of your own, written with a variable chip and shared with the project, runs
    from a block; **Outline** opens the chat with the message ready to send;
  - **Word**: a `.docx` with a real footnote, the accepted draft and both pictures (the
    chart as PNG); **Markdown**: a zip with the text, `[^1]` notes, the chart's PNG and
    CSV and the picture; **PDF**: the print view, in the light theme while printing and
    back after, printed by Chrome to an 88 KB PDF whose pages were looked at;
  - a podcast preset exports segments with timings, the quote marked to read out,
    numbered citations and numbered show notes; an investigation exports an annex with
    the sections citing each source;
  - a viewer reads the rendered text with its note numbers, with no editor, handles or
    AI;
  - light, dark and phone-width screenshots looked at; no sideways scroll on a phone.
- Four bugs the browser found and fixed: a drop that came before React rendered the last
  dragover did nothing; text menus had no name for screen readers on a phone (only an
  icon shows there); author-and-year citations used a single author's full name; and the
  block actions, stacked in a column, made every block 200 px tall.
- The lot's code review found ten more, fixed with tests: **Split** put the whole text back
  in the first block when it was left; a block clicked into and left again, without
  typing, wrote its older text over someone else's newer one; the chat and AI apps could
  rewrite a capsule's text but not read it in full; an article with numbered or
  author-and-year citations exported marks with no list of references; the editor
  numbered citations differently from the export when an empty block cited a source;
  references sorted a single author by first name; a podcast's read-out marker broke a
  quote in Markdown; figure captions were wrapped in a second pair of asterisks; listing
  prompts for someone with none read the whole user table; and pictures for exports were
  fetched outside the typed API client.

## Lot 4: what was not verified

- **Drafts from a real model.** Only the fake provider answered; no Claude, OpenAI,
  OpenRouter or local model drafted a section. How well the built-in prompts write is
  untested.
- **Word, LibreOffice and Google Docs opening the `.docx`.** The file's XML was checked
  (footnotes, media, text), not opened in an office suite.
- **Printing from Safari and Firefox**, and a real print dialog: the run replaced
  `window.print` and printed through Chrome's DevTools.
- **Two devices typing in one block** at once: the last whole text saved wins, as
  designed, but it was not exercised.
- **Touch**: dragging blocks uses HTML drag and drop, which phones do not offer; **Move
  up** and **Move down** are the way there. Only checked at phone width in Chrome.
- **Screen readers** in redact mode.
- **A long piece** (hundreds of blocks): no performance check of the editor or the
  exports.

## Lot 3: the boundary

Fixed before any code was written. Scope that shows up during the lot goes on the
follow-up list below, not into the diff.

**In:**

- **AI connections, per account, on the person's own access.** An API key for Anthropic,
  OpenAI or OpenRouter, checked when it is saved (by listing the models it can use),
  encrypted at rest with a key derived from the server's secret, and never sent back to
  the browser: only its last four characters. Each connection has a chosen model, and one
  connection is the default. Removing a connection deletes its key.
- **Ollama**, set by whoever runs the server (`OLLAMA_URL`) and offered to every account
  on that server, with the models it has. Nobody can enter a server address of their own.
- **Format this source**: from a pasted reference or a link in the add-source dialog, and
  on a source's panel. The AI answers citation fields, shown as a diff to accept field by
  field. Accepting the kind settles a kind lot 2 marked unsure.
- **Chat in a project**: a side panel, one conversation per person and project, kept on the
  server. The AI reads the board (topics, capsules, the sources they cite, never other
  people's notes) and can search your library. It answers questions and proposes changes
  as board operations, shown as a card to accept or reject. Accepted changes are applied
  by the server and credited to the AI in the history, and the person who accepted them
  is recorded. Answers stream. Only members chat, and only editors get proposals.
- **Proposals are stored** (`ai_proposal`): the operations, who proposed them, and whether
  they were accepted. Lot 8 reuses them for chart settings.
- **paperclip as an MCP connector**: a remote MCP server at `/api/mcp`, behind OAuth 2.1 from
  Better Auth's MCP plugin (metadata documents, PKCE, client metadata documents and
  dynamic client registration), with a consent page. Its tools list projects, read a
  board, search your library, add and change capsules and topics, and add sources. They
  run the same commands and queries as the app, and changes are credited to the AI app
  that made them. Settings lists connected apps and disconnects them.

**Leaves room for:** a ChatGPT connection kind; a job queue in SQLite for long runs (a chat
answer runs inside its request); MCP tools that later lots add (charts, lot 8).

## Lot 8: the boundary

Fixed before any code was written. Scope that shows up during the lot goes on the
follow-up list below, not into the diff.

**In:**

- **A dataset is a library source.** Its document is a CSV, TSV or JSON file (JSON and TSV
  become accepted document types). In the graph maker, upload one, pick one from the
  library, or paste a table copied from a spreadsheet (saved as the CSV document of a new
  source of kind *statistics and datasets*). The capsule cites the dataset (`sourceId`), so
  its caption cites it, and people in the project read the data the way they open a cited
  document today. The board holds only the chart's settings.
- **Reading the data** (`core/src/data.ts`, locale-free): the separator, quotes, the header
  row, the decimal mark and thousands separators, the encoding (UTF-8 or Windows-1252), and
  each column's type (number, date, category, text), all guessed, shown and correctable.
  JSON: a list of records, `{columns, rows}`, an object of lists, a list picked inside the
  file; nested fields flatten to `a.b`.
- **Table steps** (`core/src/steps.ts`), stored with the chart and re-run every time: hide,
  rename and retype columns, filter, sort, keep the top N, replace a value, group and
  summarise, wide to long and back, and a computed column in a small formula language of
  paperclip's own.
- **The chart format** (`core/src/charts.ts`): a versioned object on a capsule (`chart`),
  checked wherever it enters (a change, an import, an AI) and changed by `updateCapsule`, so
  it syncs, works offline and has history. The kinds the columns allow, with the reason
  for the others; columns to roles; how rows on one point combine; titles, number format
  (by language), axis range, log scale, legend, sort; colours per series or per value,
  highlight, warnings for colours too close or labels hard to read. Bars start at zero.
- **Drawing**: ECharts, loaded only when a chart is on screen. One function in core turns a
  chart and its table into ECharts' options, so the server can draw the same chart later.
  In the capsule panel: tooltips, legend switches, zoom on a time axis, "See the data", and
  downloads (PNG, SVG, the data as CSV). On the board, a small still picture of the chart,
  drawn when the card comes into view. Chart colours are tokens (`--chart-*`), light and
  dark, from a palette made for colour blindness.
- **The graph maker**: a dialog from the capsule panel of a capsule of kind *Own graph or
  table* or *Graph or data by others*, with the data, its steps, the kind, the roles, the
  colours and the settings beside a preview that redraws on every change.
- **AI chart help**, on the person's AI from lot 3: **Suggest charts** (two or three that
  suit the data, each with a reason) and **Change it in words** (a before and after to
  accept), sending the column summary and a sample, never the whole file.
- **Limits** in `LIMITS`: rows, columns, the chart's size, and points drawn (past them, a
  chart samples and says so). CSV and JSON documents download with `nosniff`, and labels
  are escaped in tooltips.

**Leaves room for:** lot 4 (a chart block in redact mode, and charts in Word and PDF
exports, drawn on the server from the same options); lot 9 (published charts drawn from
the chart format only); later versions of a dataset (charts match columns by name).

## Lot 8: what was verified

- `npm run check` passes: type-check, lint, 188 tests (57 new), the production build, and
  the OpenAPI file and web types are current.
- **Reading data** (`core/test/data.test.ts`, 15 tests): numbers as people write them
  (thousands separators, decimal commas, currencies, percent, parentheses), dates day or
  month first into ISO, a French export (semicolons, decimal commas, day-first dates)
  guessed whole, quotes and line breaks in cells, a tab-separated paste, a header row of
  years, cells that do not read left empty and counted, the person's settings over the
  guesses, unique column names, the JSON shapes and a list picked by path, Windows-1252
  and the BOM, CSV out, and the summary an AI is sent, long text cut short in it.
- **Steps** (`core/test/steps.test.ts`, 13 tests): each step, wide to long (years read as
  numbers) and back, a share of the total and a change from the row before, a step whose
  column is gone skipped and reported while the others run, the formula language's
  precedence, gaps and errors, and steps refused before they are stored; names that steps
  make cleaned like a file's (one line, at most 120 characters), a rename or a computed
  column with no name skipped, and a share of a 20,000-row column computed in one pass.
- **Charts** (`core/test/charts.test.ts`, 23 tests): `cleanChart` fills defaults, drops
  what it does not know, refuses an unknown kind, a broken step and a chart over 20 KB;
  the kinds a table allows and why not; roles guessed (years on x, measures on y, a line
  per category of long data); numbers and dates per language; colour contrast and
  colours too close; drawing each kind, with escaped tooltips, highlight greys, sampling
  past 5,000 points, whole ticks for years, still pictures spanning the data, and fonts
  safe inside an SVG attribute; dates read in UTC, series coloured as the swatches list
  them, no log scale on bars, a table chart cut at 500 rows with a note, and a rename
  taking the roles along.
- **A chart on a capsule** (`core/test/ops.test.ts`, 4 tests, and one in
  `importer.test.ts`): stored complete by `addCapsule`; set, changed and removed by
  `updateCapsule` with a history line, the same settings changing nothing; the same op
  replaying to the same board; a chart that cannot be stored refused with the board left
  as it was; an import keeping a valid chart and dropping a broken one with a warning.
- **Chart help** (`api/test/ai.test.ts`, against a fake provider): suggestions keep only
  the charts that read, the AI is sent the column summary and rows (not a file); a change
  keeps the chart's read settings; no usable chart answers `AI_BAD_REQUEST`; a change with
  nothing asked, or a summary without columns, is refused.
- **In a browser** (headless Chrome against `npm run dev`, a fresh data folder):
  - a figure capsule offers **Make a chart**; a French table pasted in becomes a library
    source of kind *statistics*, read with its guesses shown (semicolons, decimal comma);
  - ECharts loads only when the first chart is shown, from its own chunk (224 KB gzipped
    in the production build);
  - wide to long, then **Line**, picks year on x, the value on y and a line per country;
    percent, French number format and a highlight show in the preview;
  - saved, the capsule holds the chart and cites the data, with a history line; the panel
    draws it interactively; **See the data** shows the 16 rows after the step; PNG, SVG and
    CSV download as files, the pictures with title and source line, the SVG valid XML;
  - the card shows a still picture, drawn again after a reload and when the theme
    changes from light to dark;
  - a share-link visitor sees the picture and the chart, read through the project, and is
    offered no editing;
  - a file of 49,995 rows uploads, reads and draws in about 0.3 s, sampled one point in
    ten with a note; a change to it redraws in under 0.1 s;
  - a rename step typed key by key keeps the chart on the renamed column, and removing
    the step gives the old name back;
  - the graph maker fits a phone's width without sideways scrolling;
  - with a local model (Ollama, qwen2.5 14B), **Suggest charts** returned three ideas,
    which the maker fitted to the table (it left out a broken step and picked columns
    again, and said so); **Show it** previewed one beside a way back, and **Use this** took
    it; **Change it** returned a changed chart shown before use.
- Three bugs the browser found and core now covers with tests: years became the measure
  of a chart, a year axis showed "2019.5", and a card's picture drew every year at one
  point. A fourth, an SVG download that was not valid XML (and so no PNG), came from the
  quotes in the font names.
- The lot's code review found fourteen more, fixed with tests: dates drawn in the
  browser's time zone (2016 drawn as 2015 west of Greenwich), a share-of-total formula
  that took 3 s at 8,000 rows, a table chart with no row limit, a rename that lost the
  chart's roles at each key typed and could empty a column name, a card's picture that
  could be dragged off the card, step-made names longer than a file's, long text sent
  whole to the AI, a log scale and a "rows on one point" setting acting while hidden,
  automatic colours that did not match the swatches, an AI preview kept after picking
  other data, new steps offered the file's columns instead of the last step's, and the
  graph maker fetching a document that is not a table.

## Lot 8: what was not verified

- **Chart help with Claude, OpenAI or OpenRouter.** Only the fake provider and a local
  14B model were used. The local model's answers often needed fitting, and its changes in
  words were poor; better models were not tried.
- **Touch**: zoom and tooltips on a real phone or tablet. Only the phone-width layout was
  checked, in a desktop browser.
- **Other browsers**: Chrome only, not Safari or Firefox (the card pictures are SVG data
  URLs, the PNG is drawn through a canvas).
- **Screen readers**: the chart has a label and ECharts' description is on, but no screen
  reader was used. **See the data** is the accessible way to the numbers.
- **Real files from Excel and statistics offices** beyond the test fixtures (Windows-1252,
  odd header rows, notes under the table).

## Lot 3: what was verified

- `npm run check` passes: type-check, lint, 131 tests (24 new), the production build, and
  the OpenAPI file and web types are current.
- **The board as an AI reads it, and changes in plain words** (`core/test/ai.test.ts`):
  the outline keeps every capsule, the inbox and capsules whose topic is gone, cuts
  details to its budget and says so; proposed operations read as sentences; only chat
  models are offered; changes are credited to the AI or the app.
- **Keys** (`api/src/ai/secret-box.service.spec.ts`): a sealed key opens for its own row
  only, and not under another secret, tampered with or malformed.
- **The AI routes, against fake OpenAI and Anthropic servers** (`api/test/ai.test.ts`): a
  key is kept only once the provider accepts it, stored sealed and never sent back; the
  server's Ollama needs no key; formatting a reference saves nothing; a chat answer
  streams, its proposal applies only once accepted, credited to the AI, and deciding it
  again answers `PROPOSAL_CLOSED`; a change the board cannot take goes back to the AI as a problem; a viewer can ask
  but the AI gets no `propose_changes`; Claude is asked through the beta API on the
  person's key, with fallbacks, streamed tool input and no thinking parameter; clearing a
  chat keeps the board; no connection answers `AI_NOT_CONNECTED`.
- **The MCP connector, end to end** (`api/test/mcp.test.ts`, with the MCP client SDK): an
  app with no token is told where to sign in (RFC 9728 and 8414 documents); dynamic
  registration, sign-in, consent, the code with PKCE and the token; the tools list, read,
  search, add a source, create a project and change a board, credited to the app; a topic
  named by its title; another person's project is not found; Settings lists the app, and
  disconnecting it makes the next call 401 and the refresh token fail.
- **In a browser** (headless Chrome against `npm run dev` with a real Ollama,
  `qwen2.5:14b-instruct`), 15 checks pass with no console errors: the chat asks to
  connect first; a wrong Anthropic key is refused by Anthropic's real API and says so;
  Ollama connects and lists its models; Settings shows the MCP address; a question
  streams an answer with a proposal, and applying it adds the capsule, credited
  "AI (qwen2.5:14b-instruct)" in its history; the chat survives a reload; opening a capsule
  hides the chat and closing it brings it back; clearing the chat; **Fill in with AI**
  fills the form from a pasted reference; an AI app's sign-in shows the note on the
  sign-in page, then the consent page, and **Allow** sends a code back to the app; Settings
  lists the app and disconnects it.
- **A code review of the lot**, with its findings fixed: the one-answer lock is taken
  before anything is awaited; accepting a proposal claims it before applying, so a reject
  at the same moment cannot leave applied changes on a card marked rejected; a Claude step
  is retried only if none of its text was shown (it showed twice); a capsule proposed for a
  topic that does not exist is refused (it went to the inbox while the card named the
  topic); OpenAI's video and Responses-only models are not offered or picked by default;
  a model change is checked against the provider; OpenAI's SDK no longer adds an admin key
  from the server's environment; a failure before the AI starts leaves no answer marked
  running; a card applied while its answer streams updates at once. Tests cover the
  topic, the models and the model check. The lock fix was checked by reading the code: its
  test sends two questions at once and gets one `AI_BUSY`, but it passes on the old code
  too, since with SQLite the first request holds the lock before the second is read.
- A full OAuth and MCP run by hand against the dev server: the refresh token keeps
  working after the person signs out of the web app, and stops once the app is
  disconnected.
- Screenshots of the chat, the AI settings, the format diff and the consent page were
  checked at desktop width.

## Lot 3: what was not verified

- **Real Claude, OpenAI and OpenRouter answers.** No valid key was used: the chat and
  formatting ran against fake providers in the tests and a local Ollama model in the
  browser. Only Anthropic's refusal of a wrong key was seen for real.
- **Claude's and ChatGPT's own connector settings.** The tests run the same OAuth and MCP
  exchange with the MCP SDK's client, on a localhost address. A real connector needs the
  server on a public HTTPS address.
- **Client metadata documents** (an app identified by a URL instead of registering): the
  plugin is on, but no test fetches one.
- **The connector through Docker's nginx** (`/.well-known` forwarding) and behind another
  HTTPS proxy.
- **The chat on a phone**: the panel was checked at desktop width only.

## Lot 2: the boundary

Fixed before any code was written. Scope that shows up during the lot goes on the
follow-up list below, not into the diff.

**In:**

- **The source library**: one per account, with citation fields, a private note, a "to
  check" note, tags, at most one stored document, and the **Hide from friends** checkbox
  (stored now, read by lot 5). Sources are grouped by kind with counts. They filter by
  year, by the projects that cite them, by tag and by "to check", and the library has
  search.
- **The kind is guessed on entry** from the DOI, ISBN, link and file type. A weak guess is
  marked as unsure, so lot 3 knows which ones to settle. Anyone can change the kind.
- **Capsules point to a source** with a locator (a page, a timestamp). People in a project
  see the sources its capsules cite, but not the owner's notes.
- **Drag and drop**: files and links dropped on the board or on a topic each become a
  source in the dropper's library and a capsule pointing to it. An "Add documents" button
  does the same on phones.
- **Import from past AI conversations**: three prompts to copy, a published and versioned
  format, forgiving parsing, and a preview. In the preview you untick items, fix fields,
  pick where they go (library only, a project and topic, or a new project), see
  duplicates and sources with no identifier, and choose whether everything arrives marked
  "to check". Library exports go through the same preview.
- **JSON export and import**: the whole library or a selection, and a project with its
  sources (board format version 2; version 1 files still import). The account export
  includes the library.
- **Duplicate detection** by DOI, ISBN, link and identical file. The preview needs it.
  Dropping a file or link you already have reuses your source.

## Lot 2: what was verified

- `npm run check` passes: type-check, lint, 107 tests, the production build, and the
  OpenAPI file and web types are current. The lot 2 tests cover the source rules
  (`core/test/sources.test.ts`), the import format (`core/test/exchange.test.ts`),
  citations in operations (`core/test/ops.test.ts`), the HTTP routes (the lot 2 block of
  `api/test/api.test.ts`), and the document swap
  (`api/src/sources/source-documents.service.spec.ts`).
- **The document defect is fixed.** Replacing or removing a document renames the old file
  aside, writes the row, and only then deletes it; if the row fails, the old file is put
  back. The new spec makes the write fail and checks the file on disk each time. Changes
  to one document now run one after the other, so two overlapping ones (a replace and a
  remove) cannot put back each other's files; the spec checks the order.
- **In a browser** (headless Chrome against `npm run dev`, two accounts and a link visitor),
  24 checks pass with no console errors:
  - the Library link in the header, the empty library;
  - adding a source by hand (kind guessed from the ISBN), and one with a PDF (titled from
    the file, kind unsure, then confirmed), the document served;
  - replacing, removing and attaching a document from the source panel;
  - editing tags, the private note and "to check";
  - the library grouped by kind with counts, and the kind, search, tag and "to check"
    filters;
  - a duplicate ISBN flagged while typing;
  - dropping files on a topic and links on the inbox: a source and a citing capsule each,
    with the capsule kind from the source kind, and a refused `.exe` reported by name;
  - dropping a link you already have, and **Add documents** with a file you already have:
    both reuse your source;
  - a link dropped on a text field left to the field, and a drag that starts on the page
    adding nothing;
  - citing a source from the capsule form with a locator, and adding a new source from the
    picker and citing it at once;
  - board search finding a capsule by its source's author;
  - a link visitor reading the citation and opening the document, without seeing the
    owner's note or "to check";
  - a member seeing whose library a source comes from, citing a source the project cites,
    and not seeing the owner's other sources;
  - **live**: the owner renames a source, and the member's open panel follows;
  - importing a chatbot answer (with text around a code fence): the *whole project* prompt,
    the preview flagging a source with no identifier and a duplicate, fixing a link,
    leaving a source out, a new project created with its topic, capsules marked "to check",
    and the duplicate reused;
  - importing into the open project from its menu, after going back to the answer (still
    there), the capsule arriving live;
  - exporting the library, and importing that file back with no copies;
  - selecting sources for a partial export, deleting a source;
  - the library offline, from the copy on the device.
  
  The run found three bugs, all fixed: the add-source dialog opened from the capsule
  form also submitted the capsule (React passes events up through portals); re-importing
  your own export would have copied sources with no DOI, ISBN or link; and on a phone the
  new **Add documents** button pushed the project menu onto a second line.
- **A code review** of the lot found eight problems, all fixed:
  - the document swap needed one change at a time per document;
  - the page's drop guard stopped links from being dropped into text fields;
  - links and images dragged from the page itself became sources;
  - "Change the text" in the import lost the pasted answer;
  - the import preview's Year field refused negative years;
  - the progress count included refused files;
  - the topic highlight flickered in Safari and Firefox;
  - the import was offered to someone viewing through a link (only members can import).
- **The first 23 checks pass against `docker compose up`** (before the review fixes, which
  touch the web app only and the document service). Through nginx, a 25 MB document
  is stored, and a 32 MB one gets the API's `TOO_LARGE` answer, not an nginx error page
  (nginx allows 40 MB, `MAX_BODY_SIZE`).
- Screenshots of the library, the import preview and the board were checked at desktop
  width and at 390 px.

## Lot 2: what was not verified

- **Real drags from outside the browser.** The checks dispatched drop events carrying files
  and links; dragging from Finder or Explorer, or a link from Safari's or Firefox's address
  bar (Firefox also sends its own link type), was not tried.
- **Real chatbot answers.** The three prompts were not pasted into ChatGPT or Claude. The
  reader was tested on hand-written answers in the shapes chatbots use.
- **Copying a prompt** to the clipboard (headless Chrome has no clipboard).
- **Add documents on a real phone**, and the library on one. The phone layout was checked
  at 390 px in desktop Chrome.

## Lot 10: what was verified

- `npm run check` passes: type-check of the three workspaces, ESLint on the API, 101 tests,
  the production build, and the OpenAPI file and web types are current.
- **Same routes, same answers.** The 25 HTTP tests of lots 1 and 2 were moved to `fetch`
  against a real server before anything else changed, and pass unchanged against the
  NestJS API. All 38 routes of the old server are served, at the same paths.
- **The guardrails fail when broken**: a controller importing a service, an inline ESLint
  disable, a transaction opened another way, an entity that disagrees with the migrated
  schema, and `Date.now()` in `core/`. Each was tried.
- **A lot 2 database opens as it is.** A database made by the old lot 2 server (an
  account, a project with a capsule citing a source, a document, an image, an invitation,
  a link) was migrated by the new API: the only schema change is TypeORM's own
  `typeorm_migration` table, and a second run changes nothing. The new API then answered
  the project, the board, the library, the project's sources, the sharing state and the
  project list exactly as the old server did (compared field by field), served the same
  document and image bytes, accepted the old session cookie, and applied a new operation
  on top of the old log.
- The original 100-capsule board imports with no warnings (`core/test/importer.test.ts`,
  run next to that project).
- **In a browser** (headless Chrome, two accounts and an anonymous visitor), against
  `npm run dev` and again against `docker compose up`: sign-up, the project list (also
  offline, from the copy on the device), creating a project, adding a capsule with an
  uploaded image, renaming, the share dialog (invite, the manual invitation link, resend,
  turning the link on and changing its role, changing a member's role), accepting an
  invitation through the invitation page, the anonymous link view, **live sync** between
  two people, an **offline edit sent on reconnect**, leaving a project and deleting one. No
  console errors. This run found two bugs, both fixed: the web app's API folder was caught
  by the dev proxy, and the share dialog read the link switch after React had reset it.
- **Docker**: both images build on their default bases (`node:24-bookworm-slim`,
  `nginx:1.28-alpine`). `docker compose up` migrates, then both health checks turn
  healthy. nginx serves the app at any path, the service worker and the manifest with
  `no-cache`, `/assets` with a year of caching, gzip, the security headers, and forwards
  `/api` with live events unbuffered. A cross-site write gets `CROSS_SITE`. Data and the
  session survive `docker compose down` and `up`. The API runs as the `node` user, and
  stops in half a second.
- `npm run dev`: the API rebuilds and restarts on change, and Vite passes `/api` to it.

## Lot 10: what was not verified

- Real email through `SMTP_URL`, sign-in links, and GitHub and Google sign-in inside the
  NestJS API. Better Auth's handler is mounted as before and the password routes work;
  these were never tried, as in lot 1.
- Running behind a separate HTTPS reverse proxy.
- Importing a board file with images through the web dialog. The API import is tested.
- Deleting an account through the settings page. The API path is tested.

## Lot 1: what was verified

- `npm run check` passes: type-check, 25 tests, production build.
- The tests cover the operations (determinism, no-ops, validation, trash) and the
  importer. That includes the real 100-capsule board of the original project, which
  imports with no warnings. They also cover the HTTP API: access isolation, sync with
  dedup and replay, link sharing, invitations bound to an email address, owner-only
  management, uploads (SVG refused), import and export, deletion, cross-site refusal and
  invite-only signup.
- In a desktop browser against `npm run dev`, these worked: sign-up, importing the
  original board with its 11 images, live sync between two tabs, drag and drop with the
  mouse, the share dialog, the anonymous read-only link, light and dark themes, and the
  phone layout in a 390 px frame.
- `npm run db:migrate` run twice: the second run changes nothing.
- The production server without Docker (`npm run build`, then migrate and start with
  `NODE_ENV=production`) serves the API, the app at any path, the service worker and the
  manifest, with long-lived caching on `/assets` only.

## Lot 1: what was not verified

- Real email through `SMTP_URL`. Only the terminal fallback was tried.
- GitHub and Google sign-in. No OAuth app has been registered.
- Touch drag and drop, and installing the app, on a real phone or tablet.
- Accepting an invitation through the web pages. The API tests cover the endpoint.
- The Docker image on its default `node:24` base. Docker Desktop on the dev machine
  hung pulling it. The same Dockerfile was built and run with
  `--build-arg NODE_IMAGE=node:22.14.0-bookworm-slim`, plus
  `NODE_OPTIONS=--experimental-strip-types`, which Node 22.14 needs. That run covered the
  migrations, a sign-up, creating a project, data and session surviving a restart, running
  as the `node` user, a *healthy* health check, and a clean stop. `docker compose up` itself
  was not run.

## Follow-ups (out of lot 1)

Known gaps. Each one is a decision, not an oversight.

- **No purge of deleted projects.** A deleted project is hidden, and stays in the
  database and on disk. A purge job after a grace period can come with the hosted
  service (lot 7). It needs a decision on how long to keep data.
- **No storage quota per account.** Uploads are capped per file (`MAX_UPLOAD_MB`), not per
  account. It matters once strangers use the free public server, which shares a machine
  with other projects, so it comes with lot 7, before the public launch.
- **One process only.** Live events and the invitation rate limit are in memory. That is
  fine for one server. A shared bus is needed only to run several instances (lot 7).
- **SQLite only.** It is enough for one server, and Postgres is wanted only with
  scale-out (lot 7).
- **Only the owner manages sharing.** Lot 5 added ownership transfer; editors managing
  sharing is still left out (see lot 5's follow-ups).
- **No commenter role.** Lot 5 added comments, written by editors (see lot 5's follow-ups).
- **No Content-Security-Policy.** The app has no inline scripts, so a strict policy is
  easy. It was left for lot 7 so it can be tested against the hosted setup, including the
  service worker and image URLs.
- **One JavaScript bundle (139 KB gzipped).** Splitting it by route is not worth doing
  until the editor of lot 4 adds weight.
- **Capsule images are the only uploads.** Documents come with the source library (lot 2).
- **AI requests are stored but nothing runs them.** The field is imported from the
  original board and editable, and lot 3 runs it.
- **Conflict resolution is last-writer-wins per field.** That is enough for capsules.
  Draft text in lot 4 will need a CRDT.
- **The import keeps the original kinds and statuses.** They match the original board
  exactly. A board from elsewhere with unknown values falls back to *idea* and *new*, with
  a warning, rather than adding a mapping screen.
- **No link to the source code inside the app.** The AGPL asks anyone running a modified
  copy as a service to offer its source to their users. A "Source code" link in the
  settings, read from configuration, would make that easy for forks. It is small and can
  come with the next lot that touches the settings page.
- **Two "Sign in" buttons for anonymous viewers of a shared link**, one in the header and
  one in the banner. This is cosmetic, and left for the design pass.

## Follow-ups (out of lot 8)

Known gaps. Each one is a decision, not an oversight.

- **Notes on a chart** (a line at a value, a label on a point, a shaded period). The
  brainstorm's cut puts them after the graph maker and AI help.
- **Versions of a dataset** (upload next year's figures and keep last year's). Not in the
  lot's row; a source holds one document. Charts already match columns by name, so a
  replaced file keeps the settings whose columns still exist.
- **Typing a small table by hand.** Pasting a table covers the six numbers from a PDF
  report; a grid editor is a project of its own.
- **AI that cleans the table, describes a chart or checks it**, and charts from the chat or
  an AI app (which would need a tool to read a dataset). Suggesting and changing a chart in
  the graph maker come first, to see how good the answers are.
- **The piece's language for numbers.** Projects have no language until lot 6; a chart
  has its own setting until then.
- **Charts offline.** A chart's data is fetched when it is shown and kept for the session
  only, so a chart whose data was not loaded since the page opened does not draw offline.
  Keeping datasets on the device needs a size budget first.
- **Downloads in the light theme.** A picture downloads in the theme on screen, so a
  download made in the dark theme is dark. Choosing the theme of a download is a small
  setting, left until someone asks.
- **A chart straight from the board.** **Make a chart** is on a capsule of a figure kind,
  or one citing a table; a new capsule is made first. A board-level button can come with
  lot 4's blocks.
- **Changing the cited source of a capsule with a chart** in the capsule form breaks the
  chart (it then says the cited source is not a table). The form does not warn yet.
- **Excel files, maps, joining two datasets, live data from a URL** (from the
  brainstorm): a large library for `.xlsx`, shapes with their own licences, twice the
  work for the steps, and a server fetching addresses people choose. Each only if asked.
- **Two y axes**: left out on purpose; they make almost any two lines look related.
- **Steps after a rename keep the old name.** Renaming a column takes the chart's roles to
  the new name, but a later step that names the column (a filter, a group) is not changed
  and is then skipped, saying the column is gone. Renaming through the steps below it is
  a rewrite of the step list, worth it only if people rename mid-list.

## Follow-ups (out of lot 3)

Known gaps. Each one is a decision, not an oversight.

- **Sign in with ChatGPT.** OpenAI's flow for open-source apps sends people back to a
  listener on `127.0.0.1`, on their own machine: it is built for desktop and command-line
  apps. A web server needs OpenAI to select it as a private client, which only the owner
  can ask for. Connections are open to a new kind, so it slots in once there is a client.
- **The "ask AI" queue, summarising a document, suggesting structure, and a fact-check
  pass.** They are candidates in lot 3's section, not in its row. Each is a long run over
  many capsules, which wants the job queue and a cost estimate first.
- **A cost estimate before a run, and turning AI off per project.** Also candidates. No
  run in this lot is big: one chat answer, or one source.
- **Formatting many sources at once** (every kind still unsure). One at a time first, to
  see how good the answers are.
- **Ollama at an address people choose.** The server would then call any address on its
  own network on request. The operator sets it instead.
- **Read-only connections for AI apps** (OAuth scopes per tool). An app gets the person's
  whole access, as the web app does; AI apps already confirm destructive tools with their
  person. Worth it once people ask for an app that may only read.
- **Browser-based MCP clients.** `/api/mcp` and the token route answer servers, which send
  no `Origin`; a page on another site is refused by the same-origin rule. Opening them
  needs CORS on exactly those routes, and a client that needs it.
- **A job queue for AI runs.** A chat answer runs inside its request, held in memory one at
  a time per person and project, which needs one API process. The long runs above bring
  the queue.
- **The chat on a phone.** The panel takes the board's side; on a narrow screen it should
  be a sheet. Left for the design pass.

## Follow-ups (out of lot 2)

Known gaps. Each one is a decision, not an oversight.

- **BibTeX, RIS and CSL-JSON.** They are separate formats with their own quirks. The JSON
  format comes first and the others map onto it, so this is a deliberate item of its own.
- **A document viewer, with highlights turned into quote capsules.** It needs a PDF
  renderer (pdf.js), which would roughly double the bundle. That calls for splitting the
  bundle by route first, which lot 1 already deferred.
- **Phone share target, web clipper, email in.** Each one is a new entry point with its own
  surface (the PWA manifest, a browser extension, an inbound mail server). None blocks the
  library.
- **Documents are not inside JSON exports.** An export lists each document's name, type and
  size, but not its content. Carrying the files needs a zip export.
- **Dropped links keep their address as the title.** Fetching the page title means the
  server calls arbitrary addresses, which needs protection against requests to internal
  networks. Lot 3's "format this source" fills in the fields instead.
- **Free-text sources on older capsules stay as text.** Turning "Smith 2019, Nature" into a
  library source means parsing citations, which is lot 3's "format this source".
- **A collaborator's source cannot be copied into your own library.** Lot 5 copies a
  friend's source; a collaborator who is not your friend becomes one first (they are
  suggested on the Friends page).
- **Project exports skip the preview.** They carry history, statuses and a trash, which
  the preview does not show or edit. Their sources are still matched against your library,
  and duplicates are reused.
- **No storage quota per account** (already a lot 7 item). Documents make it more pressing:
  a document can be up to `MAX_DOCUMENT_MB`.
- **Sources cannot be added or changed offline.** Board changes queue on the device;
  sources may carry a file, and queueing files means keeping them on the device
  (IndexedDB) until the connection is back. Dropping a file offline says so and adds
  nothing. Worth it if people collect material without a connection.
- **The same source twice in one import file becomes two sources**, unless it is already
  in your library. Chatbots rarely repeat a reference, and merging them needs a choice in
  the preview.
- **Dropping files on the library page does nothing.** Use **Add source**, or drop them on a
  board. Small, and it fits the design pass.
- **Board chips do not show that a capsule cites a source**: the panel does. A mark on the
  chip belongs to the design pass, with the other marks.

## Follow-ups (out of lot 10)

Known gaps. Each one is a decision, not an oversight.

- **better-sqlite3 stays on 12.** TypeORM 0.3's peer range stops at 12, and npm overrides
  do not reach peer ranges. Move to 13 when TypeORM allows it.
- **TypeORM 1.x.** A major upgrade with its own migration guide, kept apart from this
  refactor so the two cannot hide each other's bugs.
- **`npm audit` reports 5 moderate findings**, all in `glob` and `minimatch`: under TypeORM
  0.3, which paperclip never asks to glob (entities and migrations are listed by hand), and
  under `workbox-build`, which runs only when the app is built. The fixes are TypeORM 1.x
  and a major `vite-plugin-pwa` release, each its own step.
- **openapi-typescript wants TypeScript 5.** The repo uses TypeScript 6 (`@nestjs/swagger`
  accepts 5 or 6, and typescript-eslint loads TypeScript's JavaScript API, which TypeScript
  7 does not have yet), and
  npm installs TypeScript 5.9 beside it for the type generator only. Revisit when
  openapi-typescript supports 6 or 7.
- **A busy database answers 500.** SQLite waits up to 5 seconds for a lock, then fails.
  A `DATABASE_BUSY` 503 that clients retry is worth adding when lot 7 puts real traffic on
  one server.
- **Nest logs every route at start-up.** Harmless, and noisy in `npm run dev`. A quieter
  logger can come with lot 7's monitoring.
- **The client address behind a second proxy.** The `web` container sends the address it
  sees, so behind Caddy or Traefik every visitor shares the proxy's address for sign-in
  rate limits. nginx's `real_ip` settings fix it, and they depend on the hosting, so they
  come with lot 7's deployment.
- **The API image is 650 MB.** It carries the whole production `node_modules`. A slimmer
  image (pruning, a distroless base) is not worth it before lot 7 deploys it.
- **The JavaScript bundle is 152 KB gzipped** (139 KB in lot 1): lot 2's code, TanStack
  Query and the typed client. Splitting by route is still left for when lot 4's editor adds
  weight.
- **A request that changed nothing can still announce a new version.** `ApplyOpsCommand`
  and `ApplyImportCommand` compare with a version read before their transaction, so a write
  landing in between makes them publish `BoardChangedEvent`. Clients then pull and find
  nothing new. Harmless, so it waits for a reason to touch that code.
- **The migrator's DataSource is not in the transaction guardrail.** It is safe because
  migrations run alone, before the API starts, and the serializer patches every
  `EntityManager` once installed. Worth a line in the guardrail when lot 3 adds a job
  runner.
- **The project list refetches when the tab becomes visible**, not on every window focus as
  before (TanStack Query's default). Switching back to a visible window no longer refreshes
  it; switching tabs does.
