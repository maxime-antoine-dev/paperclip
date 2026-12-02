# accounts

Your account as paperclip sees it: who is signed in, what it stores, the terms it
accepted (lot 7), the export of everything the account holds, and the files removed before
the account is deleted. Signing up, signing in and out, and deleting the account itself
are Better Auth's routes ([auth](../auth/README.md)).

## Routes

| Method | Path | Who | Dispatches |
|---|---|---|---|
| `GET` | `/api/me` | signed in | `GetMeQuery` |
| `GET` | `/api/me/storage` | signed in | `GetStorageQuery` (lot 7) |
| `POST` | `/api/me/storage/purge` | signed in | projects' `PurgeDeletedProjectsCommand` for your deleted projects (lot 12) |
| `POST` | `/api/me/terms` | signed in | `AcceptTermsCommand` (lot 7) |
| `GET` | `/api/me/export` | signed in | `ExportAccountQuery` |

Every route here is open before the terms are accepted (`@WithoutTerms()`): reading,
accepting, exporting and freeing what is yours; see "The terms" below.

## Commands

- `RemoveAccountFilesCommand`: removes the image folders of every project the account
  owns, deleted ones included, their published pieces' files (lot 9), and the account's
  whole folder of library documents. It has
  no route: Better Auth's `beforeDelete` hook dispatches it and waits for it
  ([`../auth/auth.module.ts`](../auth/auth.module.ts)).

- `AcceptTermsCommand` (lot 7): records that you accepted the server's terms, once per
  version. Only the current version (`GET /api/config`: `terms.version`) is accepted, so
  nobody accepts terms they were not shown.

## Queries

- `GetMeQuery`: the session's user, with `admin` (moderation's `isAdmin`) and
  `termsAccepted` (true when the server asks for no terms, or a `terms_acceptance` row has
  the current version).
- `HasAcceptedTermsQuery` (lot 12): the same answer for an account id, for the MCP route,
  which runs outside Nest's guards.
- `GetStorageQuery` (lot 7): what the account stores, from [quota](../quota/README.md),
  and its quota. Since lot 12 it says how much of it deleted projects hold
  (`use.deleted`, `use.deletedProjects`).

## The terms (lot 12)

On a server with terms (`OPERATOR_NAME` or `TERMS_URL`), the API enforces them, not only
the web app's `TermsGate`. `TermsGuard` ([`terms.guard.ts`](terms.guard.ts)), a global
guard, answers 403 `TERMS_NOT_ACCEPTED` to a signed-in account that has not accepted the
current version, on every route not marked `@WithoutTerms()`
([`../common/session/without-terms.decorator.ts`](../common/session/without-terms.decorator.ts)).
Open before accepting: what the terms screen needs and what reads or removes your own data
(`/api/me` and its storage, terms, export and purge; the connected AI apps, to see and cut
them off), `GET /api/config`, the health checks, published pages and reports. Better Auth's routes
(signing out, deleting the account) are outside Nest and stay open. Visitors who are not
signed in are left to each route's own rule. AI apps over MCP are refused by
[mcp.route.ts](../mcp/mcp.route.ts) with the same check.

`TermsService` ([`terms.service.ts`](terms.service.ts)) keeps a yes in memory (the version
only changes with the settings, at a restart, and an acceptance is never taken back) and
reads a no again every time, so accepting takes effect at once.

- `ExportAccountQuery`: one JSON file, sent as a download named
  `paperclip-export-<date>.json`. It holds the user, the projects the account owns (not
  deleted) with their boards, the projects shared with it with its role in each, and its
  library sources.

## Tables

| Entity | Table | Notes |
|---|---|---|
| `TermsAcceptanceEntity` | `terms_acceptance` | Lot 7. Primary key `(user_id, version)`, cascading from `user`. When each account accepted each version of the terms. |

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
