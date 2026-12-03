# writing

Writing prompts (lot 4): the prompts people write for drafting and checking the piece, kept
per account, private until their owner shares one with a project. The built-in prompts,
the variables a prompt can use and the rules for a valid one are in
[`core/src/prompts.ts`](../../../core/src/prompts.ts); the piece itself (sections, blocks,
citations) is assembled in [`core/src/writing.ts`](../../../core/src/writing.ts). Running a
prompt belongs to [ai](../ai/README.md) (`POST /api/projects/:id/write`), which resolves the
prompt through this module's `WritingPromptsService`.

A project's writing settings (its preset, citation style, style and target length) are not
here: they are part of the board (`board.writing`), changed by the `updateWriting`
operation, so they sync and travel in an export like the rest of the board.

## Routes

| Method | Path | Who | Dispatches |
|---|---|---|---|
| `GET` | `/api/prompts?project=<id>` | signed in; a member of the project when it is given | `ListPromptsQuery` |
| `POST` | `/api/prompts` | signed in; an editor of the project it is shared with | `SavePromptCommand` |
| `PATCH` | `/api/prompts/:pid` | its owner; an editor of the project it is shared with | `SavePromptCommand` |
| `DELETE` | `/api/prompts/:pid` | its owner | `DeletePromptCommand` |

## Commands

- `SavePromptCommand`: creates or replaces a prompt. The fields go through core's
  `cleanPrompt` (`PromptError` is `INVALID_PROMPT`): a name, a text, at least one place it
  runs (`block`, `topic`, `piece`) and the kind of answer (`text`, `check`, `chat`).
  `projectId` shares it with a project, which needs editor access there; null makes it
  private again. 100 prompts per account. Someone else's prompt answers 404.
- `DeletePromptCommand`: the owner is part of the `WHERE`, so someone else's prompt answers
  404 and nothing is deleted.

## Queries

- `ListPromptsQuery`: your prompts, and with `project` those its members shared with it,
  by name. Each says whose it is (`owner`, `mine`) and the project it is shared with;
  a prompt shared with a project that was deleted reads as private.

## Tables

| Entity | Table | Notes |
|---|---|---|
| `WritingPromptEntity` | `writing_prompt` | Cascades from `user`; `project_id` is set to null when the project row goes. `scope` is a JSON list; `answers` is checked against `text`, `check` and `chat`. Indexed by owner and by project. |

## Rules

- **A prompt is text, not code.** Its variables (`{{topic}}`, `{{capsules}}`, `{{sources}}`,
  `{{text}}`, `{{outline}}`, `{{style}}`, `{{length}}`) are filled from the board when it
  runs; an unknown variable stays as written.
- **Sharing gives running, not changing.** Members of the project run a shared prompt;
  only its owner edits or deletes it. Someone who copies it gets a prompt of their own.
- **AI apps run them too** (lot 32): mcp's `list_prompts` and `writing_brief` give an app
  the same prompts, filled the same way, and the app saves its answer through
  `change_board`, credited to it.
- **Nothing a prompt returns is saved by the server.** The AI's answers come back as
  suggestions; accepting one is an ordinary change to the board, made by the person.
