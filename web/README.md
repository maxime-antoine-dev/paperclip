# web

The paperclip web app: React 19, React Router and Vite, installable as a PWA. It talks to
the API only over HTTP. Server state outside the board lives in TanStack Query, and the
board has its own sync engine. The board's rules come from [core](../core/README.md).

## Layout

`web/src/` is Vite's root, and the build goes to `web/dist/`.

| Path | Holds |
|---|---|
| `main.tsx`, `app.tsx`, `index.html` | The entry point, then the routes and the providers (query client, session, toasts). |
| [`pages/`](src/pages) | One file per page: projects, a project (and `/s/:token` share links), the library, friends (`/friends`, lot 5), the search across projects (`/search`, lot 6), sign-in and sign-up, password reset, invitation, settings, an AI app's consent (`/consent`), the new-project dialog, and lot 7's landing page (`/` signed out), terms and privacy (`/terms`, `/privacy`), report form (`/report/:id`) and admin page (`/admin`). |
| [`board/`](src/board) | The board, its other views (`Views.tsx`, lot 6: list, table, timeline), moving a capsule with the keyboard (`moves.ts`, lot 13), the capsule panel, the share dialog, the trash, and lot 5's comments (`Comments.tsx`), activity dialog and the marks on a card (`marks.ts`: comment counts and who has it open). |
| [`library/`](src/library) | The source library's pieces (lot 2): the source form and panel, the add-source dialog, the source picker of the capsule form, the import dialog with its preview, and `documents.ts`, which turns files and links brought to a board into sources and capsules. |
| [`charts/`](src/charts) | Charts (lot 8): the graph maker and its steps editor, the chart in the capsule panel (`ChartView`), the small picture on a card (`ChartThumb`), ECharts loaded on demand (`echarts.ts`), the chart theme read from the tokens, and `dataset.ts`, which fetches a source's document and reads it. |
| [`write/`](src/write) | Redact mode (lot 4): the piece beside its outline (`WriteView`), one block per capsule with its text editor and suggestions (`Block`), moving blocks (`moves.ts`), the prompts and writing settings dialogs, the exports (`export.ts`) and the paged preview the PDF is printed from (`PreviewPiece`, `paged.ts`, lot 28), `Markdown.tsx`, which renders core's Markdown tree, and publishing (lot 9): the dialog (`PublishDialog`) and the charts it sends (`publish.ts`). |
| [`reader/`](src/reader) | The script and stylesheet of published pieces (lot 9), a second Vite entry built to `/reader/reader.js` and `/reader/reader.css`: it turns each chart's still picture into the interactive chart. No React. |
| [`ai/`](src/ai) | AI (lot 3): the chat panel of a board, the AI cards of the settings page (connections, connected apps), and **Fill in with AI** / **Fix with AI** in the source form. |
| [`components/`](src/components) | Small building blocks (`ui.tsx`), the header, the kind and status icons, and `TermsGate` (lot 7), which asks a signed-in person to accept the server's terms before any page that needs an account. |
| [`legal/`](src/legal) | The built-in terms of use and privacy policy (lot 7), in English and French, as whole texts with the server's details filled in. A starting point for an operator, not legal advice. |
| [`lib/`](src/lib) | The sync engine (`sync.ts`, with undo and redo), the interface's language (`i18n.ts`, lot 6), the session (`session.tsx`), device storage that never throws (`storage.ts`), the service worker and install prompt, the theme, date and size formatting. |
| [`server/`](src/server) | The typed API client (`client.ts`), the query client and its keys (`query-client.ts`), the generated `schema.d.ts`, and shared queries and calls: `projects.ts` (the project list, a board for a dialog) `library.ts` (your library, a project's sources, and every change to a source) and `ai.ts` (AI connections, the chat and its stream, connected apps, chart help) and `writing.ts` (prompts, and drafts and checks of the piece) and `publishing.ts` (whether the piece is published, publishing and unpublishing) and, for lot 5, `friends.ts` (friends, requests, friends' sources and articles), `comments.ts` and `activity.ts`, and, for lot 7, `account.ts` (storage, removing deleted projects for good, accepting the terms) and `admin.ts` (the admin page, and reporting a page). |
| [`i18n/`](src/i18n) | The French interface (lot 6): `fr.ts` merges one dictionary per part of the app (`fr/common.ts` for the labels core defines). |
| [`styles/`](src/styles) | `tokens.css`, then `base`, `ui`, `app`, `board`, `library`, `ai`, `charts` and `write`. |
| [`public/`](src/public) | Icons, served at the site root. |

The API client lives in `server/`, not `api/`. Vite serves `src/` at the site root, so a
folder `src/api/` would answer at `/api/...`, and in development the `/api` proxy to the
API (port 8787) would catch the requests for its own modules.

## Calling the API

Everything goes through [`src/server/client.ts`](src/server/client.ts):

- `client`: openapi-fetch, typed from `schema.d.ts`. A path, a parameter or a body the
  API does not have does not compile. Cookies go with every request (same origin).
- `unwrap(request)`: the data, or an `ApiError` with the status, the server's sentence and
  its `code` ([docs/API.md](../docs/API.md)), or a `NetworkError` when the server cannot be
  reached. Branch on the class or on `code`, never on the sentence.
- `formBody(form)`: sends a `FormData` (an image, a document) as the body of a typed call.
- `shareHeaders(token)`: the `x-share-token` header, for someone reading through a share
  link. `EventSource`, images and download links cannot send headers, so they put the
  token in `?share=` instead.
- `errorText(e)`: the sentence to show for any error.

Outside the board, use TanStack Query with `queryClient` from
[`src/server/query-client.ts`](src/server/query-client.ts). It does not retry an
`ApiError` (asking again will not change the server's mind), retries other failures at
most twice, and runs even when the browser says it is offline, so a failure becomes the
page's own offline message. Query keys live in `keys` there (`projects`,
`sharing(projectId)`, `invite(token)`, `library(owner)`, `projectSources(projectId, cited)`,
`board(projectId)`, `aiSettings`, `aiModels(connection)`, `chat(projectId)`, `apps`, `storage`, `admin(...)`), so a mutation invalidates exactly what it changed. A 503 `DATABASE_BUSY` (lot 7) is the one `ApiError` it retries, up to three times. Add a new key
there, not inline.

## The library

- **The text of documents** (lot 33, `library/SourceText.tsx`): the source panel says
  whether its document's text is read (and how many pages), not yet (**Read it now**), or
  why not; `useSourceText` asks again every 3 seconds while it is being read. Searching the
  library also lists, below the table, the passages of your documents that hold the words
  (`useTextSearch`, 3 characters at least, after a pause in the typing), the words marked.

[`src/server/library.ts`](src/server/library.ts) holds the library's queries and changes:

- `useLibrary()`: your sources, keyed by account, kept on the device under
  `paperclip:library` with the owner's id, so the library and the source picker open
  offline and never show another account's copy. Changing a source needs a connection:
  sources are not queued like board operations.
- Every change (`addSource`, `addDocument`, `updateSource`, `deleteSource`,
  `replaceDocument`, `removeDocument`) puts the server's answer in the cache and on the
  device, then refetches the sources of open boards.
- `useProjectSources(projectId, share, cited)`: the sources a board cites, as its members
  see them. `cited` (from core's `sourceIdsOf`) is part of the key, so a capsule that
  starts citing a new source refetches it. The board looks a source up in your library
  first, then in the project's.
- `documentUrl(id, via)`: a document through the project (with `?share=` for a link
  visitor), or from your own library.

Forms inside a portal still pass their events up the React tree: the add-source dialog
opened from the capsule form's picker stops its submit there, or it would submit the
capsule too.

Drops on a board go through `carriesItems` in
[`src/library/documents.ts`](src/library/documents.ts): files, or links from outside the
page. A link dropped on a text field is left to the browser, which types it in, and a drag
that starts on the page (a link or an image in a capsule) is ignored (`watchPageDrags`).
The project page also cancels drops elsewhere on the page, so a file dropped beside the
board does not open in the browser. Import is offered to project members only: the API
checks membership, not share links.

Friends' sources (lot 5) come from `useFriendSources`, only while the **Whose sources**
switch shows them (`?friend=all` or a friend's id, kept in the address). A row shows **Add
to my library**, or **In your library** when core's `findDuplicate` finds it among yours;
a copy says whose library it came from.

In [`ShareDialog`](src/board/ShareDialog.tsx), every change goes through one mutation,
`act(run, done)`, and answers with the whole sharing state, which replaces the cached one.
The mutation calls `run` later, so read what you need from the event (`e.target.value`,
`checked`, the trimmed email) into a constant before calling `act`, never inside `run`.

## AI

[`src/server/ai.ts`](src/server/ai.ts) holds the AI's queries and calls.

- **Only where it can run** (lot 29): `useHasAi()` is true when the person has a usable
  connection (their own key, or the server's Ollama), and false until that is known, so no
  button shows and then goes. Without it, the board's **Ask your AI** and its chat, Write
  mode's AI menus and prompts, **Fill in with AI** and the graph maker's AI help are not
  rendered. A connected AI app does not count: those buttons cannot reach it.
  `useAnyAi()` also counts AI apps (`/api/apps`): it decides whether "waiting for AI" (the
  card's mark, the filter, the panel's callout) shows, through `CapsuleMarksContext`.
- **The chat** (`ChatPanel`) is a panel beside the board for members, one conversation per
  person and project. `sendChat` posts the question with `parseAs: 'stream'` and reads the
  Server-Sent Events itself (`EventSource` cannot post): `text` grows the answer, `tool`
  says what the AI is reading, `proposal` adds a list of changes with **Apply** and
  **Reject**, `done` or `error` ends it. Stopping aborts the request, which stops the AI.
  The board's own sync brings applied changes in. The chat hides while a capsule or the
  trash is open, and comes back after.
- **A request for an AI** (lot 31, `board/AiRequest.tsx`): in the capsule panel, when some
  AI can take it, **Ask an AI…** writes what to do (`ask`, with `aiRequest: 'waiting'`);
  then it shows waiting or done, to change, withdraw or clear. An AI app's comment says
  "via" the app (`Comments.tsx`).
- **Undoing an app's changes** (lot 30): the Activity dialog offers editors **Undo these
  changes** on an AI app's line that has `undo`; `undoAppRuns` posts them and says how many
  changes were kept because they were changed again since.
- **Settings**: `ConnectedAppsCard` (`#apps`) first, the main way since lot 29: the address
  to give an AI app, how to connect ChatGPT and Claude, the connected apps (disconnect),
  and a first thing to ask once one is. `AiConnectionsCard` (`#ai`) after it, marked
  optional and folded while nothing is connected (open when the address asks for `#ai`):
  add a key per provider (checked by the API before it is kept), pick a model, the
  default, remove.
- **Fill in with AI / Fix with AI** (`FormatWithAi`) shows each proposed field beside the
  current one, ticked when the current one is empty, and the form takes the ticked ones.
  Nothing is saved until the form is.
- **An AI app signing in**: Better Auth sends the person to `/signin?…` (signed out) and
  then `/consent?…`. The sign-in page keeps the request and continues it once signed in
  (`oauthRequest`), and the consent page names the app and where it returns, then posts
  the decision to `/api/auth/oauth2/consent` and follows the answer. `/.well-known` goes
  to the API (the Vite proxy, nginx), and the service worker never answers it.

## Charts

A chart lives on a capsule (`capsule.chart`, changed by `updateCapsule` like any field) and
reads the source the capsule cites. Everything happens in the browser: the API stores the
settings and serves the file.

Lot 35 added a chronology, a treemap, a radar, a box plot, flows and a waterfall: drawn by
core like the others, so the graph maker (its role fields come from core's `rolesOf`),
cards, exports and published pages need nothing of their own;
[`charts/echarts-setup.ts`](src/charts/echarts-setup.ts) registers the custom series,
treemap, radar, box plot and Sankey modules.

- **The data** ([`dataset.ts`](src/charts/dataset.ts)): the document's bytes come through
  `client` (from your library, or through the project for anyone else on the board), kept
  per source and version for the session. Core reads them (`readData`, once per file and
  settings) and runs the chart's steps (`runSteps`). Nothing is kept on the device, so a
  chart whose data was not loaded since the page opened does not draw offline.
- **Drawing**: core's `drawChart` builds the ECharts option; [`echarts.ts`](src/charts/echarts.ts)
  loads ECharts (its own chunk, about 225 KB gzipped) the first time a chart is shown, with
  the SVG renderer. Colours are the `--color-chart-*` tokens, read by [`theme.ts`](src/charts/theme.ts)
  (no React, so the reader of published pages uses it too; the hook is `use-chart-theme.ts`),
  which redraws charts when the theme changes.
- **The capsule panel** shows the chart with tooltips, legend switches and zoom, its
  source, **See the data**, and downloads: PNG and SVG (drawn off-screen with the title and
  the source) and the table as CSV. **Make a chart** shows on capsules of kind *Own graph or
  table* or *Graph or data by others*, or that cite a table, for editors.
- **On a card**, `ChartThumb` draws a still SVG when the card comes into view and keeps
  it while the chart, its data and the theme stay the same. The project page provides the
  sources through `ChartSourcesContext`.
- **The graph maker** (`GraphMaker`, a full-size dialog): pick data from your library or
  the board, upload a CSV, TSV or JSON file, or paste a table (saved to your library as a
  CSV source of kind *statistics*). Then how the file was read (each guess shown, each
  changeable), the steps, the kind (each with what it is good for, or why the columns do
  not allow it), the columns for each role, the look, and the colours with their warnings,
  beside a preview. A step that removes a column the chart uses picks the roles again.
  **Ask your AI** sends `summarizeTable` of the data as read; each chart that comes back is
  fitted to the real table first (steps that cannot run are left out, roles that do not
  fit are picked again, and the card says so), then shown in the preview beside yours
  until you use it or go back. Saving dispatches `updateCapsule` with the chart, and the
  data as the capsule's source.

## Redact mode

**Write**, beside **Board** in a project's toolbar (`?view=write`, so a link opens it),
shows the board as the piece it becomes: each topic but Unsorted a section, each capsule a
block, in board order, as core's `assemblePiece` lays them out. It is the same board: no
second copy of the text exists.

- **Typing** edits the capsule's `text` (Markdown, 20,000 characters): saved 900 ms after
  typing stops and when the block is left, as an `updateCapsule`. Only typing saves, so a
  block clicked into and left again never writes back over a newer text from someone else.
  The board's copy replaces the one shown whenever nothing typed is waiting, except in the
  block being typed in, so a change from another device never moves the cursor; the last
  whole text saved wins. Text saved on a capsule marks it
  *Written*, once. **Split** cuts a block at the cursor into a new capsule with the same
  kind, status, section and source.
- **Moving**: drag a block by its handle (or a line of the outline), or **Move up** and
  **Move down**, across sections too. Each is a `moveCapsule`.
- **Figures**: a capsule's chart (`CitedChart`) or uploaded picture shows before its text,
  with the source as its caption.
- **Citations** follow the project's style: a numbered note (notes), (Arendt 1958, p. 12)
  (author and year) or [1, p. 12] (numbered), after the block's last words, and only once
  it has words. The notes and references show at the end of the piece.
- **Your AI** (editors with a connection): prompts on a block, a section, or the whole
  piece, which runs section by section with a progress line and **Stop**. Text and checks
  come back as suggestions under their blocks (**Accept**, **Accept and edit**, **Reject**,
  or all at once); nothing changes until one is accepted. A chat prompt (**Outline**) opens
  the chat with the message ready to send. **Prompts** lists the built-in ones and yours,
  where you write one with its variables, where it runs and its kind of answer, and share
  it with the project. **Settings** sets the preset, the citation style, the style and the
  target length (`updateWriting`).
- **Exports** are built in the browser ([`export.ts`](src/write/export.ts)), with only the
  blocks that have text or a figure, in the formats the preset offers:
  **Word** (`docx`, loaded on demand) with real footnotes, pictures, lists and quotes;
  **Markdown** with `[^n]` notes, as a `.zip` with a `figures/` folder when there are
  figures (each chart's picture and the table it draws, as CSV); **PDF** printed from the paged preview (lot 28), so it is the preview's pages, notes
  at the foot of their page. Charts are drawn again in the light theme as PNG; uploaded
  pictures are fetched (WebP and AVIF redrawn as PNG for Word); a picture on another site
  is linked, not embedded. A preset's export mode adds numbered sections, a list of
  references, an annex of sources (investigation) or a script with timings, quotes to read
  out and show notes (podcast).
- **Publish** (lot 9, when the server has `PUBLISHING=on`): the owner publishes the piece
  from the bar; members see **Published** and the address. The dialog draws each chart as
  the export does ([`publish.ts`](src/write/publish.ts)) and sends its table with only the
  columns it draws, plus a still picture; the server assembles everything else from the
  board. Charts over a limit (rows, count) are left out and named with the reason, and the
  largest stills go first when the whole would not fit in one request. The dialog
  refetches the status when it opens and publishes only once this device's changes are
  saved, with the board version it drew from. It names the cited sources marked *Hide
  from friends* before publishing, and says when the board changed since. With
  publishing turned off later, the owner can still unpublish. The page itself is the API's; its script is
  [`reader/main.ts`](src/reader/main.ts), which loads no data (each chart's table is on the
  page) and draws charts in the reader's theme as they scroll into view.

## The board's sync engine

`ProjectSync` ([`src/lib/sync.ts`](src/lib/sync.ts)), one per open project:

- A change is applied on screen at once with core's `applyOp`, and queued with an op id.
  The last server board and the queue are kept in `localStorage`, when someone is signed
  in and not reading through a share link.
- The queue goes to `POST /api/projects/:id/ops` in order, 50 at a time, with `since`. The
  answer's entries are replayed on the copy of the server board, then the queue on top. A
  gap, a replay that fails, or `reset` reloads the whole board.
- Server-Sent Events: `version` pulls the missing entries, `meta` and `access` reload,
  `deleted` closes the board, and `sources` calls `onSources`, which the project page uses
  to refetch the cited sources and your library. `comments` calls `onComments` (lot 5),
  which refetches the comments and the activity.
- Presence (lot 5): `hello` gives the stream's connection id, and `setFocus(capsuleId,
  view)` sends which capsule and view are open (`PUT /presence`, sent again after each
  reconnection; a failure is ignored). `presence` puts the people in the snapshot, and the
  project page leaves you out of it for the avatars in its header and the initials on
  cards. Lot 30: an AI app at work on the project comes with `app` set, shown as a bot
  among the avatars ("at work on this project").
- Offline, it retries with a backoff from 2 to 60 seconds. A 403 or 404 on sending drops
  the queue and reloads. A 503 `DATABASE_BUSY` (lot 7) keeps the batch and tries again
  the same way: nothing was written. Lot 12: a 429 `WRITE_LIMIT`, a 413 `QUOTA_EXCEEDED`
  or a 403 `TERMS_NOT_ACCEPTED` keeps the queue too, says why once (until a batch goes
  through), shows the save state as an error, and tries again after the server's
  `Retry-After`, or a minute. Any call refused with `TERMS_NOT_ACCEPTED` makes the session
  read `GET /api/me` again (`onTermsNeeded` in `server/client.ts`), so the terms show; the
  queue is in `localStorage` and goes once they are accepted.
- Undo and redo (lot 6): `dispatch` keeps, for each change, the changes that undo it
  (core's `inverseOf`, from the board just before and after); changes made in the same task
  are one step. `undo()` dispatches them, and their own inverses become the redo step; a
  new change empties the redo list. A step that no longer applies (someone else deleted
  the capsule) is dropped, and `undo()` answers why. The snapshot carries a description
  of the next undo and redo for the buttons' labels. Steps live with the tab: a reload or
  a reset of the board forgets them. The project page binds Ctrl or ⌘+Z, Shift for redo,
  and Ctrl+Y, except while typing in a field, which keeps the browser's own undo.

## Languages

The interface is in English or French (lot 6). Every sentence on screen goes through
`t()` from [`src/lib/i18n.ts`](src/lib/i18n.ts), with the English as its key:

```ts
t('Delete “{title}”?', { title: c.title })    // placeholders, never a template literal
tn(n, '{n} capsule', '{n} capsules')           // counts, by the language's plural rule
t(STATUS_LABEL[c.status])                      // a label core defines
```

- The French is in [`src/i18n/fr/`](src/i18n/fr), one file per part of the app, merged by
  `fr.ts`; `fr/common.ts` holds the labels core defines (kinds, statuses, presets, chart
  kinds...). Typography: a no-break space (`\u00a0`) before `:` `;` `?` `!` and inside
  `« »`.
- [`test/i18n.test.ts`](test/i18n.test.ts) parses the app with the TypeScript parser and
  fails on a key without its French, a French line no code uses, a lost placeholder, the
  same key said two ways, or English left on screen outside `t()` (JSX text, an
  `aria-label`, `title`, `placeholder` or similar written as a literal, a toast). A name
  or a symbol that reads the same in both languages goes in its `SAME` list.
- The interface opens in English, whatever the browser's language (lot 13; before, it
  followed the browser). French is chosen in Settings and kept in `localStorage`
  (`paperclip-lang`, outside the `paperclip:` keys that signing out clears; choosing
  English removes it), and changing it reloads the page, so `t()` can run anywhere, even in a module constant.
  `document.documentElement.lang` follows it; dates, times and sorting use `Intl` with it.
- What is not the interface keeps its own language: the piece (its exports, print view and
  published page follow the project's `writing.language` through core's `pieceTerms`),
  the user's content, and the server's messages, which are English.

## Accessibility

Lot 13 audited the app with axe (its pages and dialogs, light and dark, desktop and a
phone's width), the keyboard and the browser's accessibility tree (STATUS.md says what was
left out). What it set up, for new
code to use rather than redo:

- **Names.** Every control has one. A button that shows only an icon has an `aria-label`.
  Words that a phone hides inside a control use `visually-hidden-sm`, which keeps them for
  screen readers; `hide-sm` takes them away and is for decoration only. A card's title is
  its button (inside the card's heading), and what the card shows around it (kind, status,
  cited source, to check, date, tags) is the button's description (`aria-describedby`).
- **Announcements.** `announce(text)` from [`components/ui.tsx`](src/components/ui.tsx)
  says something politely: the page's region, or the open dialog's own one, since a modal
  dialog hides the rest of the page. Toasts go through it, and stay while hovered or
  focused. The save state is announced when it goes offline, fails, or comes back, not on
  every save. The chat's answer is read once it is finished (`aria-busy` while it streams).
  An error a person must fix is a `role="alert"`.
- **Focus.** `useFocusReturn(open, panel)` gives focus back to what opened a panel when it
  closes, or to `main` when that is gone (a deleted capsule). `SidePanel`, the capsule and
  source panels and the chat use it; native dialogs do it themselves. `Menu` is a menu
  button: arrow keys, Home and End, Escape and Tab close it and return to its button, and
  `MenuSeparator` divides it.
- **Arrow keys.** Radio groups drawn as buttons (`role="radio"` with `aria-checked`, never
  `aria-pressed`) take one Tab stop and `onRadioKeys`; the phone's topic tabs are a tab list
  with one stop too.
- **Moving with the keyboard.** On a card, Alt and the arrow keys (Option on a Mac) move the
  capsule up and down its topic or to the topic beside it (`board/moves.ts`, the same
  `moveCapsule` as a drag), keep focus on it and announce where it went. The capsule
  panel's menu has **Move up** and **Move down**; Write mode's blocks keep focus on their
  move buttons across sections.
- **Structure.** Every page has a `main` and one `h1` (the project page's is visually
  hidden), headings in order, and the project's toolbar and filters are named regions.
- **A guard test** ([`test/a11y.test.ts`](test/a11y.test.ts)) parses the app with the
  TypeScript parser and fails on a button or link whose only content is an icon and has no
  name, on `hide-sm` inside a control, and on a radio marked with `aria-pressed`.

## Document styles

Lot 26 gives each project a style sheet (core's `layout.ts`), set in Write mode's **Layout**
panel ([`write/LayoutPanel.tsx`](src/write/LayoutPanel.tsx)) and by AI apps.

- **On screen**, [`write/doc-style.tsx`](src/write/doc-style.tsx) puts the layout in a
  context; each kind of text takes its style inline (`docProps`), since the CSP allows style
  attributes and not style sheets built at run time. `MarkdownBlocks` styles paragraphs,
  headings, quotes and lists; Write mode and the paged preview style the title, the section
  headings, captions, notes and references. `.piece--styled` makes the stylesheets' own
  typography step back. A colour set in a style shows on paper and on a light screen; on a
  dark one the text keeps the theme's ink (`data-colored`).
- **Fonts**: twelve OFL families in `src/public/doc-fonts/` (fetched by
  `scripts/doc-fonts.mjs` from Fontsource), declared in `styles/doc-fonts.css` (Newsreader and
  Instrument Sans are the app's own, in `tokens.css`). A face is fetched when some text uses
  it, kept by the service worker afterwards, and not precached.
- **Word**: the export turns the sheet into Word styles (Title, Heading 1 to 3, Quote, List
  Paragraph, Caption, footnote text, References, header, footer), sets the paper, margins,
  a title page, the table of contents (a field Word fills on opening) and the page numbers
  by section, and embeds each font's four faces, turned from WOFF into TrueType in the
  browser ([`write/woff.ts`](src/write/woff.ts)). Word lays its pages out itself: numbers
  that start several pages into the text start on its second page there.
- **Figures and paragraphs** (lot 34): `loadFigures` puts "Figure 2." before a figure's
  caption when the layout numbers figures (core's `numberedCaption`), so Word, Markdown and
  the preview read it from one place; Write mode numbers them the same (`figureNumbers`).
  Each figure's frame takes core's `figureCss` (its width and side: the layout's, or its
  capsule's `display`), its caption above or below, and a border class. Word sets the
  picture's size, the paragraph's side and border, a table's width and side, `firstLine` in
  the paragraph styles, `pageBreakBefore` on section headings, and a page break before a
  block that asks for one; the paged preview breaks the same with CSS. Each block's menu in
  Write mode (**How this block is laid out**) sets its figure's width and side, and a new
  page before it; `MenuItem` says a picked choice (`pick`, `checked`).
- **The piece's structure** (lot 36): Write mode shows the front matter (set in the writing
  settings), each section's title in the piece, a menu per section (hide its heading, a
  new page, copy a reference to it, move it to the start, earlier, later or to the end),
  a block's connector and what the piece's checks found on it, and a **Reference** button
  beside **Note** that puts `{fig:…}` or `{sec:…}` at the cursor. The block's layout menu
  adds the text around a figure on a side and keeping it with its text. The board's topic
  menu moves a topic to the start or the end, and its form sets the title in the piece.
  The preview, once open, makes its pages again a moment after the board changes;
  `loadFigures` keeps a cache of the figures it drew (`FigureCache`) and draws again only
  those whose capsule or data changed. Word writes a wrapped picture as a floating table on
  its side, a kept figure with `keepNext`, a hidden heading as none, and the front matter
  under the title.
- **Front matter** (lot 37): the writing settings list the authors as rows (name and
  affiliation, moved and removed); `FrontMatter.tsx` writes the subtitle, the byline and the
  abstract in their own text types for Write mode and the preview, and Word has styles of
  the same names. In the preview the text after a figure on a side runs beside it until the
  next figure or the section's end (`print-block--figure` clears).

## Notes and headings

Lot 27: a capsule's text takes `^[…]` notes and `##`, `###` headings (core's Markdown). The
piece numbers the notes with the citations (`assemblePiece`), so `MarkdownBlocks` shows a
`ref` as its number; a note in a text read alone (a suggestion) shows in brackets. The
block editor's **Note** button wraps the selection in `^[…]` (or leaves an empty one at the
cursor), keeping the focus in the text. Word gets real footnotes and heading styles 2 and 3;
the Markdown export writes the text back from the tree (`blocksMarkdown`), notes as `[^n]`.
Since lot 32 the export's text is core's `pieceMarkdown`, which AI apps read too
(`read_piece`); `toMarkdown` only writes the figures and their files.

## The paged preview

Lot 28: **Preview** in Write mode's toolbar shows the piece cut into real pages, and the PDF
is those pages printed (**Export › PDF** opens the preview and its print dialog).
[`write/PreviewPiece.tsx`](src/write/PreviewPiece.tsx) draws the piece once, hidden: a title
page, the contents with an empty cell per heading, the sections, and each note in place
(`NotesInlineContext` turns a note's number into the note). Paged.js
([`write/paged.ts`](src/write/paged.ts), loaded on demand) cuts it into pages of the
paper and margins chosen (`pageCss`) and floats each note to the foot of its page, numbered
in the same order as the piece. Then `decoratePages` adds what Paged.js leaves to the app:
the header, footer and page numbers (`pageMarks`: from the chosen page, at the chosen
number, none on the title page) and the contents' page numbers, read from where each
heading landed. The theme is light while it is open, as paper is.

**The CSP is unchanged.** Paged.js puts its CSS in `<style>` elements, which the app's policy
(`style-src 'self'`) refuses; `loadPaged` patches its `Polisher` to adopt constructed style
sheets instead, which the policy does not govern, and keeps its empty `<style>` out of the
page. Checked with the production build under nginx's policy: no violation.

## Generated types

`npm run openapi:export` writes `api/openapi.json` from the API, then
`src/server/schema.d.ts` from it. Never edit `schema.d.ts` by hand. `npm run check` runs
`openapi:check`, which fails when either file is behind the API's routes and DTOs, so
commit both with the change.

## Styles

The look is the "paper on a desk" design system (lot 11): a warm canvas, white cards and
pages, a pine accent, and one colour per meaning (plum for the AI, burnt orange for "to
check", six colours for people).

- **Tokens.** Colours, type, spacing, radii, sizes, layers and motion are CSS variables in
  [`src/styles/tokens.css`](src/styles/tokens.css), named after Tailwind v4's namespaces
  (`--color-*`, `--text-*`, `--space-*`, `--radius-*`, `--shadow-*`, `--size-*`) but plain
  CSS: no Tailwind. Light by default; dark follows the system, or Settings
  (`data-theme`). Components and the other stylesheets use the tokens, never raw colours,
  so a design pass changes `tokens.css` only.
- **A guard test** ([`test/styles.test.ts`](test/styles.test.ts)) fails when a stylesheet
  or a component uses a raw colour, reads a variable that is defined nowhere, or brings back
  a name the design system retired (`--color-bg`, `--color-text`, `--shadow-1`, …).
- **Fonts.** Instrument Sans for the interface, Newsreader for the piece (Write mode,
  exports, published pages), as variable WOFF2 files in `src/public/fonts/`, served by the
  app and precached by the service worker. Both are under the SIL Open Font License
  (`OFL.txt` next to them).
- **Breakpoints.** Phone under 640px, tablet to 1023px, desktop from 1024px. A project and
  the library fill the screen (`.shell`): the header and toolbar stay, the work area
  scrolls, and a panel sits beside it on a desktop, over it on a tablet, and becomes a
  bottom sheet on a phone. `hide-sm` and `show-sm` switch at the phone breakpoint.
- **Shared parts** are in [`components/ui.tsx`](src/components/ui.tsx): `Button` (default,
  primary, ghost, danger, AI), `Avatar` (a person colour from the name), `KindBadge`,
  `StatusSwatch`, `Mark` (AI, to check, unsure, hidden), `Menu`, `Dialog` and `SidePanel`.

## Lot notes

- Lot 28 added the paged preview above, which replaced lot 4's print view (`PrintPiece`).

- Lot 27 added notes of one's own and headings 2 and 3, above, and the Note button.

- Lot 26 added the document styles above: the **Layout** panel and its button in Write
  mode's toolbar, the styles on Write mode's page, the print view and published pages, and
  the Word export's styles, page, contents, numbers and embedded fonts.

- Lot 13 is the accessibility pass above. The interface now opens in English, and the
  terms screen lets someone who will not accept export their projects and delete their
  account (`DeleteAccount`, shared with Settings).

- Lot 11 is the design pass: the tokens and fonts above, the header with the app's places
  (or a project's breadcrumb, with the project menu on its title), the project toolbar
  (Board or Write, the four views, undo, search, filters, **Ask your AI**, **New capsule**;
  Write mode's actions sit in the same bar), the board's columns and cards (kind, status,
  who has it open, cited source, "to check", date, tags, comments), topic tabs and a
  **New capsule** button on phones, the capsule and source panels (kind in the head,
  **Edit** and **Delete** in its menu, status and topic changed in place), Write mode's
  outline, page and suggestions, the writing settings as a panel, the chat as a sheet on
  phones, and the library as a table with filter chips. One **Sign in** button, in the
  header, for someone reading through a share link.

- Lot 7 added the landing page for a signed-out visitor, the terms gate and the sign-up
  checkbox (only when the server has terms), the terms and privacy pages, the report form
  that published pages link to, the admin page and its header link for `ADMIN_EMAILS`, the
  storage card in Settings, and the removed-page notice of the publish dialog. The app's
  own Content-Security-Policy is set by nginx (`web/nginx.conf.template`): scripts,
  styles, fonts and connections from the site only.

- Lot 6 added undo and redo (toolbar and keys), the **List**, **Table** and **Timeline**
  views (`?view=`, and `?capsule=` to open one), tags and a date in the capsule form, on
  cards and in the filters, the **Search** page and its link in the header, the French
  interface (`i18n/`, `lib/i18n.ts`, the Settings language), and the piece's language in
  the writing settings. Capsules saved before lot 6 have no `tags` or `date`.

- Lot 5 added the Friends page and its count in the header, the **Whose sources** switch of
  the library, comments in the capsule panel and in redact mode's blocks, presence in the
  header and on cards, the Activity dialog (project menu), **Make … the owner** in the share
  dialog, and the friends audience of the publish dialog, offered even when the server does
  not publish to strangers. A sign-in that returns to a published page (`/a/…`) loads it
  from the server instead of the router.

- Lot 4 added redact mode: the `write/` folder, **Board** / **Write** in the toolbar,
  `Menu`'s `text` and `disabled`, the chat's `draft`, `loadDocumentBytes` and
  `lightChartTheme` for exports, and the `--font-serif` and `--measure` tokens. Capsules
  saved before lot 4 have no `text`, and boards no `writing` (they read as the blank preset
  with notes).

- Lot 8 added charts: the `charts/` folder, the chart section and **Make a chart** in the
  capsule panel, the picture on a card, the `--chart-*` tokens, and `Dialog`'s `full` size.
  Capsules saved before lot 8 have no `chart`.

- Lot 3 added the chat on a board (**Ask AI**), the AI cards in Settings, the consent page,
  and the AI buttons of the source form.

- Lot 2 added the library page (`/library`), the source panel and form, the source picker
  and citation in the capsule panel, dropping files and links on the board and on a topic,
  **Add documents**, the import dialog, and the export buttons. Capsules saved before lot 2
  have no `sourceId` or `locator`, and the capsule form treats both as empty.
