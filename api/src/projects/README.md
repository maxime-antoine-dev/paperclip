# projects

A project: its row, its members, and who may do what on it. It owns creating, renaming,
deleting and leaving a project, the project list, and `ProjectAccessService`, which every
project command and query asks first. It does not own the board's changes
([board](../board/README.md)), invitations and the share link
([sharing](../sharing/README.md)), or creating a project from a file
([exchange](../exchange/README.md)).

## Routes

| Method | Path | Who | Dispatches |
|---|---|---|---|
| `GET` | `/api/projects` | signed in | `ListProjectsQuery` |
| `POST` | `/api/projects` | signed in | `CreateProjectCommand`, or exchange's `ImportBoardCommand` when the body has `import` |
| `GET` | `/api/projects/:id` | viewer | `GetProjectQuery` |
| `PATCH` | `/api/projects/:id` | editor | `RenameProjectCommand` |
| `DELETE` | `/api/projects/:id` | owner | `DeleteProjectCommand` |
| `POST` | `/api/projects/:id/leave` | signed in, viewer | `LeaveProjectCommand` |

Each handler checks the role through `ProjectAccessService.check`.
`ProjectRoleGuard(min)` ([`project-role.guard.ts`](project-role.guard.ts)) runs the same
check before the body is read, by dispatching `CheckProjectAccessQuery`. It is for routes
that take a file, and this module has none.

## Commands

- `CreateProjectCommand`: a project from a template (its board counted against the
  owner's quota since lot 7) (the first one, *Blank*, when the id
  is unknown), with its owner as a member, in one transaction. `language` (lot 6) is the
  piece's (`writing.language`; the web app sends the interface's). Without a known one,
  none is chosen: the AI follows the material's language and the piece reads as English,
  as for a project from before lot 6. A French project starts with its template's topics, and its *Unsorted*
  topic, in French (core's `presetTopics` and `inboxTitle`).
- `RenameProjectCommand`: a new title. Publishes `ProjectRenamedEvent`.
- `DeleteProjectCommand`: sets `deleted_at`, which hides the project from everyone at
  once. Publishes `ProjectDeletedEvent`.
- `LeaveProjectCommand`: removes your own membership.
- `PurgeDeletedProjectsCommand` (lot 7): removes for good the projects deleted more than
  `PURGE_AFTER_DAYS` ago (30 by default), with their rows (members, links, invitations,
  op log, uploads, publication, by cascade), their images and their published files. Then
  it sweeps folders of images or published pages whose row is gone, leaving any changed in
  the last hour (a first publish writes its files before its row). Answers
  `{ projects, folders }`. `npm run purge` ([`../purge.ts`](../purge.ts)) dispatches it,
  from cron (docs/deploy.md). With an `ownerId` and 0 days (lot 12), accounts'
  `POST /api/me/storage/purge` dispatches it for one owner's deleted projects, without the
  sweep.

## Queries

- `ListProjectsQuery`: the projects you are a member of, not deleted, most recently
  changed first, with your role, the owner and the summary counts.
- `GetProjectQuery`: one project with its whole board, its version, your role and its owner.
- `CheckProjectAccessQuery`: your role, or the usual 404 or 403. `ProjectRoleGuard` uses it.

## Events

- `ProjectRenamedEvent` and `ProjectDeletedEvent`, published here and handled by
  [live-events](../live-events/README.md), which sends `meta` and `deleted`.

## Tables

| Entity | Table | Notes |
|---|---|---|
| `ProjectEntity` | `project` | `state` is the board as JSON, `version` the number of logged changes, `summary` the counts for the list, `deleted_at` the soft delete. Cascades from its owner in `user`. |
| `ProjectMemberEntity` | `project_member` | Primary key `(project_id, user_id)`. The owner has a row too. `via_link_id` references `share_link` with `on delete cascade`, so turning the link off removes those who joined through it. |

## Rules

- **Access** ([`project-access.service.ts`](project-access.service.ts)). A member row gives
  its role. Otherwise a live share link of this project, from `x-share-token` or
  `?share=`, gives the link's role to someone signed in, and `viewer` to an anonymous
  visitor, even on an edit link. Otherwise the answer is 404 `PROJECT_NOT_FOUND`, so a
  project's existence is not revealed. A role too low gives 403: `OWNER_ONLY` when the
  owner was needed, `READ_ONLY` otherwise.
- **A deleted project is gone** for every route: `findLive` skips it, and its share link
  stops working. ([`projects.service.ts`](projects.service.ts))
- **The owner cannot leave** their own project, and leaving never removes an owner row.
  They can hand it to a member first (sharing's transfer, lot 5), which makes them an editor.
  ([`commands/leave-project/leave-project.handler.ts`](commands/leave-project/leave-project.handler.ts))
- A title is trimmed, required, and at most 160 characters (`projectTitle`).
- After creation, only board's `BoardService.applyOps` writes `state`. Renaming changes
  the title and `updated_at`, not the board.
- **`project_source` follows the board.** It lists exactly the library sources the board
  cites, in its capsules and its trash, and skips ids of sources that no longer exist.
  `syncProjectSources` runs at creation and after every change.
  ([`projects.service.ts`](projects.service.ts))
- `addMember` inserts or updates a member. An update keeps the date the person joined.
- **Deleting is soft, then the purge.** The row, its log and its images stay for
  `PURGE_AFTER_DAYS`, so an operator can bring a project back by hand, and count in the
  owner's quota until then (lot 12). `npm run purge` then removes them: one project per
  transaction, the rows first (a guarded `delete ... where deleted_at <= ?`), the files
  after, outside it. Their owner can remove theirs now, from Settings (accounts'
  `POST /api/me/storage/purge`): the same command with `ownerId`, guarded on it too, and
  without the sweep of orphan folders, which stays the operator's.
  ([`commands/purge-deleted-projects/purge-deleted-projects.handler.ts`](commands/purge-deleted-projects/purge-deleted-projects.handler.ts))

## Lot notes

- `project_source` and `syncProjectSources` came with lot 2.
