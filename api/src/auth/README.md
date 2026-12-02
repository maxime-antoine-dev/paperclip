# auth

Accounts and sessions, through Better Auth: email and password, sign-in links by email,
GitHub and Google when their keys are set, email confirmation, password reset and account
deletion. It also tells the sign-in page how this server signs people in. It does not own
the account export or the files removed with an account ([accounts](../accounts/README.md)),
nor invitations ([sharing](../sharing/README.md)).

## Routes

| Method | Path | Who | Dispatches |
|---|---|---|---|
| any | `/api/auth/*` | anyone | Better Auth's own handler, not a Nest route |
| `GET` | `/api/config` | anyone | `GetServerConfigQuery` |

Better Auth is mounted in [`../app.factory.ts`](../app.factory.ts) before Nest's JSON body
parser, because it reads the raw body itself. Its routes are not in the OpenAPI file; the
ones the web app uses are listed in [docs/API.md](../../../docs/API.md).

## Queries

- `GetServerConfigQuery`: the API version, `signup` (`open` or `invite-only`), the mail
  delivery (`smtp` or `console`), whether email confirmation is required, the social
  providers that are set up, and `limits`: the largest capsule image and source document,
  in bytes (`MAX_UPLOAD_MB`, `MAX_DOCUMENT_MB`), so the app refuses a file before sending it.
  Since lot 7 also `quota` (bytes per account, or null), `terms` (null when the operator
  set neither `OPERATOR_NAME` nor `TERMS_URL`; otherwise the version to accept, the
  operator's name and address, and their own pages if any), `sourceUrl` (the AGPL source
  link) and `purgeAfterDays`.

## Hooks

Better Auth calls other modules through the buses ([`auth.module.ts`](auth.module.ts)):

- When an account is created on an invite-only server, or on a full one (`MAX_USERS`):
  sharing's `HasPendingInviteQuery`.
- Before an account is deleted: accounts' `RemoveAccountFilesCommand`. It is awaited, not
  an event, so the files go before the rows that point to them.

## Tables

| Table | Notes |
|---|---|
| `user`, `session`, `account`, `verification` | Better Auth's. Created and changed by its own migrator, which `npm run db:migrate` runs before paperclip's migrations. |

[`entities/user.entity.ts`](entities/user.entity.ts) reads `user` for names and emails
(`synchronize: false`). paperclip's code never writes to it.

## Rules

All in [`auth.ts`](auth.ts) unless named.

- **Email confirmation only with real mail.** When `SMTP_URL` is set, a password account
  must confirm its address before it can sign in, so nobody can claim someone else's
  address and the invitations sent to it. Without `SMTP_URL`, nobody could confirm, so it
  is not required.
- **Invite-only sign-up.** With `SIGNUP=invite-only`, an account is created only for an
  email in `ALLOWED_EMAILS` (an address, or `@domain`) or one with a pending invitation.
  The check runs in Better Auth's `user.create.before` hook, so it covers every way an
  account is made.
- **A full server** (lot 7). With `MAX_USERS`, `user.create.before` refuses a new account
  once the server has that many, unless the address is invited or in `ALLOWED_EMAILS`.
- **A suspended account has no session** (lot 7). `session.create.before` refuses any
  account with an `account_suspension` row, whatever the way of signing in. Suspending
  deletes its sessions ([moderation](../moderation/README.md)).
- Passwords have at least 8 characters. A sign-in link works once, for 15 minutes.
- **Rate limits.** Better Auth limits sign-in attempts per client address, except when
  `PAPERCLIP_TESTING=true`. The address is the socket's unless `TRUST_PROXY=true`: the
  handler overwrites `X-Forwarded-For`, so a client cannot choose its own.
  ([`../app.factory.ts`](../app.factory.ts)) Since lot 7, tighter rules for sign-up (10 an
  hour per address), sign-in links, password resets and confirmation emails (5 every 15
  minutes), and, once the server sends real email, at most 3 emails an hour to one email
  address per client address asking and 20 in all (`MailLimits`,
  [`mail-limits.ts`](mail-limits.ts)), all in memory. Since lot 12, AI apps registering
  themselves (`/oauth2/register`) are held to 30 an hour per address, on top of the OAuth
  provider's 5 a minute, which a script could keep up all day; an app known by its
  metadata document (cimd) does not register.
- `APP_URL` is the only trusted origin, on top of the same-origin check in
  [common](../common/README.md).
- Better Auth has its own connection to the database file, with foreign keys on, closed
  when the app stops ([`auth-database.ts`](auth-database.ts)).
- The rest of the API reads the signed-in person from `req.sessionUser`, set once per
  request by the session middleware in [common](../common/README.md).
