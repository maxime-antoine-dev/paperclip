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

The board is the plan, and this lot turns it into text.

- **An editor per topic**: each topic gets a draft beside its capsules, in Markdown or
  rich text, with a word count and a target length.
- **Draft a section (you)**: write the draft of one topic from its capsules and sources,
  with citations kept.
- **Full draft (you)**: draft the whole piece from the structure, topic by topic, in order.
- **Built-in prompts (you)**: a library for outlines, a section draft, an introduction,
  a conclusion, a shorter version, a change of tone, and a check that every claim has a source.
- **Custom prompts (you)**: write your own prompt with variables such as `{{topic}}`,
  `{{capsules}}`, `{{sources}}`, `{{style}}` and `{{length}}`. Keep it private or share
  it with a project.
- **Style guide per project**: voice, audience, language and citation style, fed to every prompt.
- **Versions**: every AI draft is a new version, and you can compare and restore.
- **Traceability**: each paragraph knows which capsules it uses, and a capsule becomes
  *written* when a kept paragraph uses it.
- **Export** to Markdown, Word and PDF, with a bibliography in the chosen style.

## Lot 5: Working together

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
- Duplicate a project, archive a project, and a gallery of templates (article,
  investigation, thesis chapter, podcast episode, grant proposal).
- Interface languages, starting with French.
- An accessibility pass: keyboard drag and drop, screen reader labels, contrast.
- A read-only public page for a finished board.

## Lot 7: Hosted service

- A landing page, terms, privacy policy, and a data processing agreement for EU customers.
- Plans and billing, with quotas on storage and members.
- An admin page: users, storage, abuse reports.
- Content-Security-Policy, error reporting, uptime checks, automated off-site backups.
- More than one server: a shared event bus, Postgres as an option.
- A desktop app (Tauri) if the installed web app is not enough, for example to keep
  projects as local files.

## Open decisions

- **Licence and visibility.** The repository is private, so nobody else can clone it yet.
  To let anyone self-host, make it public with a licence. AGPL-3.0 keeps anyone who runs
  a modified hosted copy obliged to publish their changes. MIT lets anyone do anything,
  closed forks included.
- **Name.** "paperclip" is a working name. Check trademarks and domains before launch.
- **Hosting.** One machine with a persistent disk is enough: a small VPS with Docker, or
  Fly.io or Railway with a volume. Pick an EU region for EU users.
- **Pricing.** Self-hosting is free. A hosted free tier with limits, and a paid plan for
  more storage and members? AI costs nothing for the operator, so plans can stay cheap.
- **Lot order.** Sources (lot 2) before AI (lot 3) makes the AI more useful, because it
  has real sources to work with. The other way round gets the AI in front of people sooner.
