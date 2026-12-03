# comments

Comments on capsules (lot 5): a thread per capsule, for the people working on a project.
They are rows of their own, not board operations: they are conversation about the board,
not the board, so they never go into its log, its history, an export or a published piece.

## Routes

| Method | Path | Who | Dispatches |
|---|---|---|---|
| `GET` | `/api/projects/:id/comments` | viewer | `ListCommentsQuery` |
| `POST` | `/api/projects/:id/comments` | editor | `AddCommentCommand` |
| `PATCH` | `/api/projects/:id/comments/:cid` | editor, the author | `EditCommentCommand` |
| `PUT` | `/api/projects/:id/comments/:cid/resolved` | editor | `ResolveCommentCommand` |
| `DELETE` | `/api/projects/:id/comments/:cid` | editor: the author, or the owner | `DeleteCommentCommand` |

Every route answers the project's whole list (`CommentListDto`), oldest first; the app
groups it by capsule.

## Commands

- `AddCommentCommand`: `{ capsuleId, body }`. The capsule must be on the board or in its
  trash (`NOT_FOUND` otherwise). Lot 31: an AI app's comment (mcp's `add_comment`,
  `finish_request`) carries `via`, the app's name; the person is still its author.
- `EditCommentCommand`: `{ body }`, by its author only (`NOT_AUTHOR`). Sets `edited_at`.
- `ResolveCommentCommand`: `{ resolved }`. Any editor resolves a comment, or opens it again.
- `DeleteCommentCommand`: by its author, or by the project's owner (`NOT_AUTHOR` otherwise).

Each publishes `CommentsChangedEvent`; [live-events](../live-events/README.md) sends
`comments` to the open boards.

## Queries

- `ListCommentsQuery`: every comment of the project, with its author's and resolver's names.

## Tables

| Entity | Table | Notes |
|---|---|---|
| `CommentEntity` | `comment` | `capsule_id` is a board id, not a foreign key (capsules live in `project.state`). Cascades from `project` and from the author; `resolved_by` becomes null when that account goes. Indexed on `(project_id, created_at)`. `via` (lot 31): the AI app that wrote it for its author, null otherwise. |

## Rules

- **Editors comment, viewers read.** There is no commenter role yet: it needs the role
  check constraints rebuilt, a follow-up in [STATUS.md](../../../STATUS.md). An anonymous
  visitor on an edit link is a viewer, so commenting always needs an account.
- **A body** is trimmed, not empty, and at most 4,000 characters (`COMMENT_MAX`). It is
  Markdown, shown with the same renderer as capsule text (no HTML).
- **It counts** (lot 12): in the project owner's storage, so adding or editing one is
  refused (413 `QUOTA_EXCEEDED`) once they are more than 110% over their quota, and
  against its writer's hour of writing (429 `WRITE_LIMIT`, see [quota](../quota/README.md)).
- **A capsule deleted for good** (emptied from the trash) leaves its comments in the table,
  shown only in the activity, under "Untitled". They go with the project.
- Comments appear in the project's activity ([activity](../activity/README.md)).
