# moderation

What the operator of a public server needs to answer for it (lot 7): readers report
published pages, the operator removes or restores them, and suspends accounts. It also
serves the admin page. It does not own publishing itself ([publishing](../publishing/README.md)),
the storage counts it shows ([quota](../quota/README.md)), or refusing a suspended account's
sign-in ([auth](../auth/README.md)) and MCP tokens ([mcp](../mcp/README.md)).

## Routes

| Method | Path | Who | Dispatches |
|---|---|---|---|
| `POST` | `/api/reports` | anyone | `ReportPageCommand` |
| `GET` | `/api/admin/overview` | admin | `GetAdminOverviewQuery` |
| `GET` | `/api/admin/accounts?q=` | admin | `ListAccountsQuery` |
| `POST` | `/api/admin/accounts/:id/suspend` | admin | `SuspendAccountCommand` |
| `POST` | `/api/admin/accounts/:id/unsuspend` | admin | `LiftSuspensionCommand` |
| `GET` | `/api/admin/reports?all=true` | admin | `ListReportsQuery` |
| `POST` | `/api/admin/reports/:id/dismiss` | admin | `DismissReportCommand` |
| `POST` | `/api/admin/pages/:id/remove` | admin | `RemovePageCommand` |
| `POST` | `/api/admin/pages/:id/restore` | admin | `RestorePageCommand` |

"admin" is `AdminGuard` ([`admin.guard.ts`](admin.guard.ts)): signed in (401
`SIGN_IN_REQUIRED`), with an address in `ADMIN_EMAILS` that is confirmed (403 `ADMIN_ONLY`),
even without SMTP: there, the operator signs in once with a sign-in link, which only the
server's log shows, so whoever signed up first with the address does not become admin. `isAdmin` is the same check, which `GET /api/me` answers as
`admin`.

## Commands

- `ReportPageCommand`: a report of a page that is up and that the person reporting may
  read (publishing's `readable`: anyone else gets the 404 of no page, so a report does not
  reveal a friends' page), by its address or id, with a reason
  from core's `REPORT_REASONS`, details (needed for `other`) and an email to answer to (a
  signed-in reader's by default). The row is written, then each `ADMIN_EMAILS` address is
  emailed, at most 20 emails an hour in all. With no admin, the report is only logged.
- `DismissReportCommand`: closes a report as dismissed. The page stays up.
- `RemovePageCommand`: the page answers 410, and every open report of it closes as removed.
  Its snapshot and files stay.
- `RestorePageCommand`: clears the removal. The page is back as it was.
- `SuspendAccountCommand`: in one transaction, an `account_suspension` row, the end of
  every session of the account, and the removal of the pages of the projects it owns.
  Answers `{ pagesRemoved }`. Refused for yourself and for an address in `ADMIN_EMAILS`.
- `LiftSuspensionCommand`: removes the row. The removed pages stay removed.

## Queries

- `GetAdminOverviewQuery`: counts of accounts (and suspended ones), projects (and deleted
  ones waiting for the purge), open reports, the storage of the whole server by kind, the
  disk that holds `DATA_DIR`, and the limits set (quota, sign-up, `MAX_USERS`, publishing).
- `ListAccountsQuery`: the newest 200 accounts, or those whose address or name contains
  `q`, with their projects, storage, last session and suspension. `more` says others exist.
- `ListReportsQuery`: open reports, newest first, then (with `all`) the closed ones, at
  most 200. Each names the page, its state (`up`, `unpublished` by its owner, or
  `removed`) and its owner.

## Tables

| Entity | Table | Notes |
|---|---|---|
| `AbuseReportEntity` | `abuse_report` | Cascades from its `publication`. `reporter_id` is set null when the reader's account goes. `resolution` is `dismissed` or `removed`. |
| `AccountSuspensionEntity` | `account_suspension` | Primary key `user_id`, cascading from `user`. One row per suspended account. |

`publication.removed_at` (lot 7) is publishing's column, written here through
`ModerationService.removePages`.

## Rules

- **A removed page stays removed.** `publication.removed_at` is checked by every way to
  reach a page: the page and its pictures (410 and 404), friends' lists, and publishing
  again (`PAGE_REMOVED`, before and inside the transaction). Unpublishing it is still
  allowed, and keeps it removed. ([`moderation.service.ts`](moderation.service.ts))
- **Reports are limited per client address**: 5 an hour, refused ones counted, kept in
  memory. Behind a proxy the address is the visitor's only with `TRUST_PROXY=true` and
  the proxy's `REAL_IP_FROM` set (docs/deploy.md).
  ([`commands/report-page/report-page.handler.ts`](commands/report-page/report-page.handler.ts))
- **The email goes after the row**, outside the transaction, and its failure is logged,
  not answered: the report is recorded either way.
- **A suspended account is cut off everywhere**: Better Auth's session hook refuses it a
  session, the MCP route refuses its tokens (`GetAppUserQuery`), and its sessions are
  deleted when it is suspended. Pages of projects it does not own are not touched. A board
  it had open keeps its live stream until it reconnects, as anyone losing access does
  ([live-events](../live-events/README.md)): the stream carries version numbers and who
  is there, never content, which comes from routes that need the session.
- Every admin route checks again: the web app's `admin` flag only decides whether the menu
  shows the page.
