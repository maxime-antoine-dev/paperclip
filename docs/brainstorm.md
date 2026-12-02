# Brainstorm

Every feature idea so far, grouped into **lots**. A lot is one shippable increment, one
pull request, and one row in [STATUS.md](../STATUS.md). The order below is a proposal.
Ideas marked **(you)** came from the product owner, the others from the first
brainstorm. Nothing here is committed to until it moves into a lot in STATUS.md.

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

## Open decisions

- **Name.** "paperclip" is a working name. Check trademarks and domains before launch.
