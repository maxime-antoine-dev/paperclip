# activity

A project's activity (lot 5): who did what, newest first, for the Activity dialog. It has
no table: it is read from rows that exist already, the board's change log (`op_log`, which
names the person or the AI behind every change), comments, members and the publication.

## Routes

| Method | Path | Who | Dispatches |
|---|---|---|---|
| `GET` | `/api/projects/:id/activity` | viewer | `GetActivityQuery` |

## Queries

- `GetActivityQuery`: at most 150 lines (`ActivityItem`, [`activity.types.ts`](activity.types.ts)).
  One person's board changes less than 15 minutes apart are one line ("added 2 capsules,
  edited 1 capsule"), naming up to three of the capsules with their title now. Each
  comment, each member joining and each publish, republish or unpublish is a line of its
  own. The last 3,000 board changes are read.

## Rules

- **Only what is stored is told.** A member who left, a role changed, a link turned off or
  a transfer leaves no row, so it is not in the activity. A comment deleted is gone from
  it too. A member's line gives the role they have now; the creator's own row (written
  with the project) is not a line, whoever owns the project since.
- Changes made by the AI (an accepted proposal, lot 3) are its own lines, marked as the AI's.
- Viewers see the activity, including anonymous visitors through a link: it shows names,
  never addresses.
