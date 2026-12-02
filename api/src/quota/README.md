# quota

The storage quota of each account (lot 7, `QUOTA_MB`, 1000 by default, `0` for none). It
has no route and no table: it counts what other modules store, and the modules that store
something ask it first. `GET /api/me/storage` ([accounts](../accounts/README.md)) and the
admin page ([moderation](../moderation/README.md)) show its counts.

## Services

- `QuotaService` ([`quota.service.ts`](quota.service.ts)), from a global module:
  - `usage(userId)` and `usageOf(userIds)`: bytes of images, documents, boards (with their
    history) and published pieces, and the total.
  - `check(ownerId, adding, 'yours' | 'project')`: throws 413 `QUOTA_EXCEEDED` when
    `adding` more bytes would take the account over its quota. `project` words the error
    for an editor adding to someone else's project.

## What is counted

| Part | Counted from | Whose |
|---|---|---|
| images | `upload.size` | the owner of the project |
| documents | `source.file_size` | the owner of the library |
| boards | `project.state` and every `op_log.op` of the project | the owner of the project |
| published | `publication.snapshot` and `publication.files_size` | the owner of the project |

Deleted projects are not counted: nobody can open them, and `npm run purge` removes them
after `PURGE_AFTER_DAYS` (see [projects](../projects/README.md)).

## Who checks

| Where | Adding |
|---|---|
| uploads' `UploadImageCommand` | the image, to the project owner |
| sources' `AddSourceCommand`, `SetSourceFileCommand` | the document (a replaced one counts the difference) |
| projects' `CreateProjectCommand`, exchange's `ImportBoardCommand` and `ApplyImportCommand` | the new board |
| publishing's `PublishCommand` | the new snapshot and files, minus the ones they replace |

## Rules

- **Checked before something new is stored, never on edits.** A board's changes go through
  `BoardService.applyOps` unchecked: blocking someone mid-sentence is worse than a board
  going a little over, and a board has its own 5 MB limit.
- **It follows ownership.** A project handed on (sharing's transfer, lot 5) counts for its
  new owner from then on, with its images, history and published piece.
- The count is five `sum()` queries per check, on the owner columns: no running total to
  keep in step.
- **Checked, then stored**: the check reads outside the transaction that stores. Uploads
  sent at the same moment can each pass and take an account a little over, by at most
  what they add together. Accepted: a quota protects the disk from slow abuse, not from
  a burst that the upload size limits already bound.
