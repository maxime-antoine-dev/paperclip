# ai

AI on a board (lot 3), on each person's own key: their connections to AI providers,
formatting a source, the chat in a project with the changes it proposes, help with a
chart (lot 8), and drafts and checks of the written piece (lot 4). What an AI
sees of a board and the check its changes go through ([`ai-board.service.ts`](ai-board.service.ts))
are shared with [mcp](../mcp/README.md), where an AI app works on the board itself. The
board text, the changes in plain words and the actors are in
[`core/src/ai.ts`](../../../core/src/ai.ts), so the web app tells them the same way.

## Routes

| Method | Path | Who | Dispatches |
|---|---|---|---|
| `GET` | `/api/ai/connections` | signed in | `ListConnectionsQuery` |
| `POST` | `/api/ai/connections` | signed in | `AddConnectionCommand` |
| `PATCH` | `/api/ai/connections/:cid` | its owner | `UpdateConnectionCommand` |
| `DELETE` | `/api/ai/connections/:cid` | its owner | `RemoveConnectionCommand` |
| `GET` | `/api/ai/connections/:cid/models` | its owner | `ListModelsQuery` |
| `GET` | `/api/ai/ollama/models` | signed in | `ListModelsQuery` (null connection) |
| `POST` | `/api/ai/format-source` | signed in | `FormatSourceCommand` |
| `POST` | `/api/ai/chart` | signed in | `ChartAiCommand` |
| `POST` | `/api/projects/:id/write` | editor | `WriteAiCommand` (lot 4) |
| `GET` | `/api/projects/:id/chat` | member | `GetChatQuery` |
| `POST` | `/api/projects/:id/chat` | member | `SendChatMessageCommand`, answered as Server-Sent Events ([docs/API.md](../../../docs/API.md#the-chat-stream-lot-3)) |
| `DELETE` | `/api/projects/:id/chat` | member | `ClearChatCommand` |
| `POST` | `/api/projects/:id/chat/proposals/:pid` | the person who asked | `DecideProposalCommand` |

## Commands

- `AddConnectionCommand`: checks the key by listing the provider's models (20 s), takes the
  asked model if the key can use it, else `suggestedModel`, and saves the connection with
  its key sealed. At most 10 per person; the first is the default.
- `UpdateConnectionCommand`: another model (one the provider lists for this key), another
  key (checked first), or the default.
  `RemoveConnectionCommand`: the oldest remaining connection becomes the default.
- `FormatSourceCommand`: citation fields for a pasted reference (`text`, 4000 characters at
  most) or one of your sources (`sourceId`, without its note or tags). The answer is read
  by core's import reader and nothing is saved: the web app shows the fields to take.
- `ChartAiCommand` (lot 8): `suggest` asks for two or three charts that suit some data;
  `change` sends a chart and what to change, in words (1000 characters at most). The data
  comes as core's `summarizeTable` of the table as read, before any step: the columns, their
  types, ranges and a few examples, and the first 15 rows (60 KB at most). The server never
  sees the file. Each chart in the answer goes through `cleanChart`; one that does not read
  is dropped, and none at all is `AI_BAD_REQUEST`. A change keeps the chart's read settings.
  Nothing is saved: the graph maker fits each chart to the real table (it leaves out steps
  that cannot run and picks columns again) and shows it before it is used.
- `WriteAiCommand` (lot 4): runs a writing prompt (a built-in one or a custom one, through
  [writing](../writing/README.md)'s `WritingPromptsService`) on one block or one section of
  the piece. The prompt's variables are filled by core's `promptVariables` from the board
  and the sources it cites; the capsules, each with its id, are added when the prompt does
  not ask for them, and so is `ask` (1000 characters at most). A prompt for the whole piece
  runs one section at a time, from the web app. The AI answers JSON (`writeSystem`): text
  for blocks (`answers: text`) or a sentence to check (`answers: check`). Answers for
  capsules not asked about are dropped, the first answer per capsule kept, and each text
  goes through `cleanText`. No text at all is `AI_BAD_REQUEST`; no check is an answer.
  Nothing is saved: the editor shows each answer as a suggestion, and accepting one is an
  ordinary change by the person. A chat prompt is refused here: the web app puts it in the
  chat. 180 s, 8000 tokens of answer.
- `SendChatMessageCommand`: saves the question and an answer marked `running`, sends the
  board outline and the last 30 messages to the AI, streams the answer, and saves it however
  it ends. The AI may call `read_capsules` (every field, the written text in full since lot 4)
  and `search_library`, and editors' AIs `propose_changes`.
- `DecideProposalCommand`: accepting applies the changes through `ApplyOpsCommand`, credited
  to the AI. `ClearChatCommand`: deletes your messages and proposals in the project.

## Queries

- `ListConnectionsQuery`: your connections (never a key, only its last four characters),
  and whether this server offers Ollama.
- `ListModelsQuery`: the chat models a connection can use, asked of its provider.
- `GetChatQuery`: your newest 200 messages in a project, oldest first, and their proposals.

## Tables

| Entity | Table | Notes |
|---|---|---|
| `AiConnectionEntity` | `ai_connection` | Cascades from `user`. `provider` is checked against the four providers. `key_sealed` is `v1.<iv>.<tag>.<data>`. One default per person, by a partial unique index. |
| `AiMessageEntity` | `ai_message` | Cascades from `project` and `user`. `actor` (JSON) names the AI that answered; `stop` says why an answer stopped early (`refused`, `limit`, `steps`, `stopped`, `running`, `error: ...`). |
| `AiProposalEntity` | `ai_proposal` | `ops` holds the checked operations, `lines` their description. `status` is `pending`, `accepted` or `rejected`, by a check constraint. Its message going sets `message_id` to null. |

## Rules

- **Keys are the person's, sealed, and never sent back.** AES-256-GCM with a key derived
  from `AUTH_SECRET` (HKDF), bound to `<userId>/<connectionId>`, so a sealed key copied to
  another row does not open ([`secret-box.service.ts`](secret-box.service.ts)). A changed
  secret makes old keys unreadable: those connections say so and ask for the key again.
- **The SDKs get the key explicitly**, and no other credential (`authToken`, OpenAI's admin
  key, organization and project are null), so neither reads one from the server's
  environment: a request never runs on the operator's account. Only the operator's
  `*_BASE_URL` and the SDKs' `*_CUSTOM_HEADERS` variables apply, which are for a gateway.
- **Models**: only chat models are offered (no embedding, image, audio or video models, nor
  OpenAI's Responses-only ones). A new connection starts on Claude Opus or Sonnet when the
  key has them, OpenAI's newest plain GPT, or else the newest model listed.
- **Ollama is the operator's.** Only `OLLAMA_URL` points the server at one; nobody can make
  it call an address of their own.
- **Claude** goes through Anthropic's SDK on the beta messages API: streamed, tool inputs
  streamed as they are written (`eager_input_streaming`), and the server-side fallback on
  the models that take it. No `thinking` parameter, so every Claude model works. Inside an
  answer's tool loop, each assistant turn goes back exactly as it came; across questions,
  only the text is kept. OpenAI, OpenRouter and Ollama go through OpenAI's SDK
  ([`providers/`](providers/)). At most 8 steps per answer.
- **An AI changes nothing on its own.** Its changes are checked like any operation (and a
  capsule may cite only your sources or ones the project already cites), then stored as a
  proposal. A topic named by its title is read as that topic, and a capsule for a topic that
  does not exist is refused rather than left in the inbox. Accepting claims the proposal
  first (so a reject at the same moment loses), then applies the changes as the person,
  with op ids `<proposal id>:<i>`; if that fails, the proposal is pending again.
- **Who did what.** Accepted changes are credited to `aiActor(provider, model)` in the
  board's history; `op_log.user_id` stays the person who accepted.
- **A chat counts** (lot 12): its messages and proposals in the project owner's storage, so
  a question is refused (413 `QUOTA_EXCEEDED`) once they are more than 110% over their
  quota, and the question against the asker's hour of writing (429 `WRITE_LIMIT`, see
  [quota](../quota/README.md)).
- **One answer at a time** per person and project (`AI_BUSY`), held in memory: one API
  process. The lock is taken before anything is awaited. Closing the request stops the AI.
  A Claude step whose tool input fails to parse is tried again only if none of its text
  was shown yet.
- **Each person has their own chat** in a project. Viewers can ask, and are never offered
  `propose_changes`.

## Lot notes

- The module is lot 3, except chart help (lot 8). Projects, sources and capsules from
  before them need nothing.
- Left for later lots (see STATUS.md): signing in with ChatGPT instead of a key, the
  ask-AI queue on capsules (`aiRequest`), summaries, structure suggestions, the
  fact-check pass, cost estimates, and turning AI off per project. From lot 8: an AI that
  cleans a table, describes or checks a chart, and charts from the chat or an AI app.
