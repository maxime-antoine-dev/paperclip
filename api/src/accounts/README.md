# accounts

Your account as paperclip sees it: who is signed in, the export of everything the account
holds, and the files removed before the account is deleted. Signing up, signing in and
out, and deleting the account itself are Better Auth's routes ([auth](../auth/README.md)).
It has no table of its own.

## Routes

| Method | Path | Who | Dispatches |
|---|---|---|---|
| `GET` | `/api/me` | signed in | nothing: answers the session's user |
| `GET` | `/api/me/export` | signed in | `ExportAccountQuery` |

## Commands

- `RemoveAccountFilesCommand`: removes the image folders of every project the account
  owns, deleted ones included, their published pieces' files (lot 9), and the account's
  whole folder of library documents. It has
  no route: Better Auth's `beforeDelete` hook dispatches it and waits for it
  ([`../auth/auth.module.ts`](../auth/auth.module.ts)).

## Queries

- `ExportAccountQuery`: one JSON file, sent as a download named
  `paperclip-export-<date>.json`. It holds the user, the projects the account owns (not
  deleted) with their boards, the projects shared with it with its role in each, and its
  library sources.

## Rules

- **Files first, then rows.** The files go first. Then Better Auth deletes the user, and
  the database cascade removes the owned projects (with their members, links,
  invitations, op log and uploads) and the library sources (with their `project_source`
  rows). Since lot 5 it also removes the account's friendships, the friend requests it
  sent or that named it, and its comments, in other people's projects too (a comment it
  resolved stays, without the resolver).
  ([`commands/remove-account-files/remove-account-files.handler.ts`](commands/remove-account-files/remove-account-files.handler.ts))
- Images the account uploaded to other people's projects stay with those projects. Their
  `upload.user_id` becomes null.
- The export carries the boards as stored, and the sources with the owner's notes. It does
  not carry the images or documents themselves.
  ([`queries/export-account/export-account.handler.ts`](queries/export-account/export-account.handler.ts))

## Lot notes

- `sources` in the export, and removing the library documents, came with lot 2. Exports
  made before lot 2 have no `sources` field.
