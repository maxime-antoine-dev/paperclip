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

## Hooks

Better Auth calls other modules through the buses ([`auth.module.ts`](auth.module.ts)):

- When an account is created on an invite-only server: sharing's `HasPendingInviteQuery`.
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
- Passwords have at least 8 characters. A sign-in link works once, for 15 minutes.
- **Rate limits.** Better Auth limits sign-in attempts per client address, except when
  `PAPERCLIP_TESTING=true`. The address is the socket's unless `TRUST_PROXY=true`: the
  handler overwrites `X-Forwarded-For`, so a client cannot choose its own.
  ([`../app.factory.ts`](../app.factory.ts))
- `APP_URL` is the only trusted origin, on top of the same-origin check in
  [common](../common/README.md).
- Better Auth has its own connection to the database file, with foreign keys on, closed
  when the app stops ([`auth-database.ts`](auth-database.ts)).
- The rest of the API reads the signed-in person from `req.sessionUser`, set once per
  request by the session middleware in [common](../common/README.md).
