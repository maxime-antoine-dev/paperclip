# The API

Every route, with its inputs and answers, is in the OpenAPI file
[api/openapi.json](../api/openapi.json). A running API also shows it at `/api/docs`
(Swagger UI) and `/api/docs-json`. This page covers what the OpenAPI file does not say:
the conventions every route follows, the error codes, the live events, the chat stream,
the account routes that Better Auth serves, the public server's routes, the MCP connector,
and published pages.

`npm run openapi:export` rewrites the OpenAPI file from the code, and then the web app's
types from it. `npm run check` fails when either is out of date, so a route or payload
change always shows up in a pull request.

## Conventions

- **One origin.** The web app and the API are served from the same address: Vite passes
  `/api` to the API in development, and the `web` container does in Docker. Session cookies
  and the same-origin check below depend on it.
- **Sessions** are Better Auth's cookies. Routes that need an account answer 401
  `SIGN_IN_REQUIRED` without one.
- **Writes from other sites are refused.** A `POST`, `PUT`, `PATCH` or `DELETE` under
  `/api/` whose `Origin` header is not `APP_URL` gets 403 `CROSS_SITE`, before any other
  check. Requests with no `Origin` header (scripts, `curl`) are let through to the normal
  checks.
- **Share links.** A visitor holding a link token sends it as the `x-share-token` header,
  or as `?share=<token>` where a header cannot be set (image and document URLs, the live
  events). It gives the link's role, except that an anonymous visitor is always a viewer.
- **A project you cannot see does not exist.** Without access, every project route answers
  404 `PROJECT_NOT_FOUND`, never 403, so the answer does not reveal that the project exists.
- **A busy database** (lot 7): a write that waited too long for SQLite's lock answers 503
  `DATABASE_BUSY` with `Retry-After: 1`. Nothing was written; the web app tries again by
  itself (the board keeps the change pending, other requests retry up to three times).
- **Abuse limits** (lot 12): what an account writes (board changes, comments, AI chat
  questions, source entries) counts against an hour (`WRITE_MB_PER_HOUR`): past it, 429
  `WRITE_LIMIT` with `Retry-After` in seconds. The same writes are refused with 413
  `QUOTA_EXCEEDED` once the owner of what they change stores more than 110% of their
  quota. The board keeps refused changes pending and sends them again later.
- **The terms** (lot 12): on a server with terms, a signed-in account that has not
  accepted the current version gets 403 `TERMS_NOT_ACCEPTED` on every route but the
  `/api/me` routes (who you are, storage, terms, export, purge), `/api/apps` (connected AI
  apps), `GET /api/config`, the health checks, published pages and reports. AI apps over
  MCP are refused too.
- **Bodies** are JSON objects, up to 10 MB. Image and document uploads are
  `multipart/form-data` with the file in a `file` field. Uploads over the size limit are
  refused from their `Content-Length`, before the body is read.
- **Downloads.** An image never changes once uploaded, so it is cached for a year. A
  document can be replaced, so it carries an `ETag` and answers 304 when it matches.
- **Published pages** (lot 9) are the one place the API answers with HTML: `/a/<id>-<slug>`
  (served under `/api/a/`) is a page, and its 401, 404 and 410 are pages too, not JSON. A
  page the operator removed after a report (lot 7) answers 410 too, saying so. A
  piece for friends (lot 5) answers 401 with a sign-in page to a signed-out visitor, and
  404 to someone signed in who is neither the author's friend nor a member of the project.
  A page is in the piece's language (lot 6), not the visitor's. See
  [the publishing module](../api/src/publishing/README.md).
- **Messages are English.** Error messages, and the reasons core gives for refusing a
  change, are in English whatever language the web app shows (lot 6). A client acts on the
  `code`, and shows the `error` as it is.
- **Search** (lot 6): `GET /api/search?q=` looks in every project you are a member of,
  with the same words-and-`#tags` matching as a board's search box; see
  [the search module](../api/src/search/README.md).

## Errors

Every error answer has the same body:

```json
{ "error": "This project does not exist, or you do not have access to it.", "code": "PROJECT_NOT_FOUND" }
```

`error` is a sentence for people and may change. `code` is for clients and does not: branch
on the code, never on the sentence. The codes are listed in `ERROR_CODES`
(`api/src/common/api-error.ts`). `api/src/common/filters/all-exceptions.filter.ts` turns
everything thrown into this shape. An unexpected error is logged on the server and answers
500 `SERVER_ERROR`, without its details.

| Code | Status | When |
|---|---|---|
| `INVALID_JSON` | 400 | The body is not valid JSON. |
| `INVALID_REQUEST` | 400 | A field is missing or wrong (the first problem is named), the body is not a JSON object, or the request makes no sense (the owner leaving their own project). |
| `INVALID_CHANGE` | 400 | A board operation was refused by core (`OpError`): unknown capsule, bad field, a chart that cannot be stored, a limit reached. |
| `INVALID_SOURCE` | 400 | A source was refused (`SourceError`), or it has neither a title nor a link. |
| `INVALID_IMPORT` | 400 | An import file or import request was refused (`ImportError`). Nothing was imported. |
| `INVALID_PROMPT` | 400 | A writing prompt was refused (`PromptError`, lot 4): no name or text, no scope, an unknown answer kind, too long, or over 100 prompts. |
| `SIGN_IN_REQUIRED` | 401 | The route needs an account. |
| `CROSS_SITE` | 403 | A write came from another site. |
| `READ_ONLY` | 403 | You can view this project but not change it. |
| `OWNER_ONLY` | 403 | Only the project's owner can do this. |
| `NOT_AUTHOR` | 403 | Only the author of a comment can edit it (lot 5). |
| `PUBLISHING_OFF` | 403 | Publishing at a link or publicly is off on this server (lot 9): the operator set `PUBLISHING=off` (it is on by default since lot 7). A piece for friends (lot 5) publishes either way. |
| `WRONG_ACCOUNT` | 403 | The invitation was sent to another email address than the one you are signed in with. |
| `PAGE_REMOVED` | 403 | The operator removed this piece's published page after a report (lot 7). It cannot be published again until they restore it. |
| `ADMIN_ONLY` | 403 | The admin routes are for the addresses in `ADMIN_EMAILS`, once confirmed (lot 7): by the confirmation email, or by signing in once with a sign-in link. |
| `TERMS_NOT_ACCEPTED` | 403 | The server asks everyone to accept its terms, and this account has not accepted the current version (lot 12). Accept them (`POST /api/me/terms`) and try again. |
| `EMAIL_NOT_VERIFIED` | 403 | Accepting an invitation, or sending a friend request (lot 5), needs a confirmed email address (only when the server sends email). |
| `NOT_FOUND` | 404 | No such route, image, document, source, invitation, link, friend request, comment or capsule, or no such person among the members of your projects. |
| `PROJECT_NOT_FOUND` | 404 | The project does not exist, was deleted, or you have no access to it. |
| `ALREADY_MEMBER` | 409 | The person you invite already has access. |
| `AI_NOT_CONNECTED` | 409 | No AI connection to use (lot 3): connect one in settings, or the one named is gone. |
| `AI_KEY_UNREADABLE` | 409 | The connection's key cannot be opened on this server (its `AUTH_SECRET` changed), or Ollama is no longer offered. Give the key again. |
| `AI_BUSY` | 409 | The AI is still answering your previous question in this project. |
| `PROPOSAL_CLOSED` | 409 | The proposal was already accepted or rejected. |
| `PUBLISHING_BUSY` | 409 | The piece is being published already, was published or unpublished from somewhere else at the same time, or the board changed since the charts were drawn (`boardVersion`) (lot 9). Publish again. |
| `INVITE_CLOSED` | 410 | The invitation was accepted, revoked or has expired. |
| `TOO_LARGE` | 413 | The body, image or document is over its limit (`MAX_UPLOAD_MB`, `MAX_DOCUMENT_MB`). |
| `BOARD_FULL` | 413 | The board reached its size limit (5 MB). |
| `QUOTA_EXCEEDED` | 413 | Storing this would take the account over its storage quota (`QUOTA_MB`, lot 7), or, for a change to what exists (board changes, comments, AI chat, source entries), the account already stores more than 110% of it (lot 12). In someone else's project, the quota is the owner's. Deleted projects count until they are removed for good. |
| `UNSUPPORTED_FILE` | 415 | Not an image type the board accepts (PNG, JPEG, GIF, WebP, AVIF; never SVG). |
| `AI_KEY_REFUSED` | 422 | The AI provider refused the API key (when connecting it, or later). |
| `RATE_LIMITED` | 429 | Too many invitations sent in the last hour (40 per person), 100 friend requests waiting for an answer (lot 5), or more than 5 reports in an hour from one address (lot 7), or more than 60 files fetched from links in an hour for one account through the connector (lot 25). |
| `AI_RATE_LIMITED` | 429 | The AI provider says the key is over its rate or spending limit. |
| `WRITE_LIMIT` | 429 | The account wrote more than `WRITE_MB_PER_HOUR` in the last hour (lot 12): board changes, comments, AI chat questions and source entries. `Retry-After` says in how many seconds enough of the hour has gone by. |
| `SERVER_ERROR` | 500 | Something unexpected went wrong. |
| `AI_BAD_REQUEST` | 502 | The AI provider refused the request (a model the key cannot use, an answer it declined), or its answer could not be used (no chart that reads, for `POST /api/ai/chart`; no text for any of the blocks asked, for `POST /api/projects/:id/write`). |
| `AI_UNAVAILABLE` | 502 | The AI provider could not be reached, answered with an error, or did not answer in time. |
| `DATABASE_BUSY` | 503 | The database stayed locked longer than the wait allows (lot 7). Nothing was written: try again; the answer carries `Retry-After: 1`. |
| `NOT_READY` | 503 | `GET /api/health/ready` only: the database does not answer, or the disk is nearly full (lot 7). |

Better Auth's own routes (below) answer with Better Auth's error shape,
`{ "message": "...", "code": "..." }`, not this one.

## Live events

`GET /api/projects/:id/events` is a Server-Sent Events stream for an open board. It takes
the same access as reading the project (`?share=` for a link visitor). Each event's `data`
is JSON:

| Event | Data | What the client does |
|---|---|---|
| `version` | `{ "type": "version", "version": 12 }` | Sent first, then after every change. Pull the operations since the version you have. |
| `meta` | `{ "type": "meta" }` | The project was renamed. Reload the project. |
| `access` | `{ "type": "access" }` | Sharing changed. Reload, which may now answer 404. |
| `sources` | `{ "type": "sources" }` | A source the project cites was edited or deleted (lot 2). |
| `deleted` | `{ "type": "deleted" }` | The project was deleted. |
| `hello` | `{ "type": "hello", "connection": "cx_..." }` | Sent first (lot 5): this stream's id, which `PUT /api/projects/:id/presence` names. |
| `presence` | `{ "type": "presence", "people": [{ "id", "name", "capsuleId", "view" }] }` | Who else has the board open, and on which capsule (lot 5). Sent on every arrival, departure and move. One entry per person, however many tabs they have. |
| `comments` | `{ "type": "comments" }` | A comment was added, edited, resolved or deleted (lot 5). Reload the comments. |
| `ping` | empty | Every 25 seconds, to keep proxies from closing the stream. |

`PUT /api/projects/:id/presence` with `{ "connection", "capsuleId", "view" }` says which
capsule and which view (`board` or `write`) a signed-in member has open. It is kept in
memory only, for as long as that stream is open: nothing about presence is stored.
Anonymous link visitors see who is there but are never shown.

## The chat stream (lot 3)

`POST /api/projects/:id/chat` with `{ "text": "..." }` asks your AI about a project. Errors
found before the answer starts (`AI_NOT_CONNECTED`, `AI_BUSY`, no access) are ordinary JSON
errors. Otherwise the answer is a Server-Sent Events stream, one JSON `data` per event:

| Event | Data |
|---|---|
| `start` | `{ "type": "start", "question": <message>, "answerId": "..." }`: the question is saved. |
| `text` | `{ "type": "text", "text": "..." }`: the next piece of the answer. |
| `tool` | `{ "type": "tool", "label": "Reading 3 capsules…" }`: what the AI looks up. |
| `proposal` | `{ "type": "proposal", "proposal": <proposal> }`: changes it proposes, saved as pending. |
| `done` | `{ "type": "done", "answer": <message> }`: the answer as saved. Always last, unless the connection dropped. |
| `error` | `{ "type": "error", "code": "AI_...", "message": "..." }`: the provider failed; `done` follows. |

Closing the request stops the AI; the answer is saved with `stop: "stopped"`. A proposal is
applied only by `POST /api/projects/:id/chat/proposals/:pid` with `{ "accept": true }`, as
the person, credited to the AI in the board's history.

## Accounts (Better Auth)

Better Auth serves everything under `/api/auth/`. These are the routes the web app uses,
through `better-auth/react`. The full list is in
[Better Auth's documentation](https://www.better-auth.com/docs).

| Route | What it does |
|---|---|
| `POST /api/auth/sign-up/email` | Creates a password account. On an invite-only server, only invited addresses and `ALLOWED_EMAILS` may. |
| `POST /api/auth/sign-in/email` | Signs in with a password. When the server sends email, the address must be confirmed first. |
| `POST /api/auth/sign-in/magic-link` | Emails a sign-in link. |
| `POST /api/auth/sign-in/social` | Starts GitHub or Google sign-in. Callbacks: `/api/auth/callback/github` and `/google`. |
| `POST /api/auth/request-password-reset`, `POST /api/auth/reset-password` | Password reset by email. |
| `POST /api/auth/change-password`, `POST /api/auth/update-user` | Settings page. |
| `POST /api/auth/delete-user` | Deletes the account. Files of the projects it owns are removed first. |
| `POST /api/auth/sign-out` | Signs out. |
| `GET /api/auth/get-session` | The session, as Better Auth sees it. The app uses `GET /api/me` instead. |

Sign-in attempts are rate-limited per client address. Behind a proxy, set
`TRUST_PROXY=true` so the address comes from `X-Forwarded-For`; Docker Compose sets it.

Since lot 7, a public server adds these limits to Better Auth's routes. They answer with
Better Auth's error shape:

- Per client address: 10 sign-ups an hour, and 5 magic links, password resets or
  confirmation emails every 15 minutes (status 429).
- Per email address, once the server sends real email: sign-in links, resets and
  confirmations together, at most 3 an hour for each client address asking and 20 an hour
  in all. One visitor cannot keep someone from getting their own link, and nobody can fill
  an inbox. Over the limit, no email is sent, and the answer looks the same as when one is,
  so the limit does not tell anyone which addresses have accounts.
- `MAX_USERS`: once the server has that many accounts, sign-up answers 403 "This server is
  not taking new accounts for now." People with a pending invitation, or in
  `ALLOWED_EMAILS`, can still sign up.
- A suspended account (lot 7) cannot open a session: sign-in answers 403 "This account is
  suspended."

The limits are kept in the API's memory: they start again when it restarts, and hold for
one API process (which is all paperclip runs).

## The public server (lot 7)

| Route | Who | What it does |
|---|---|---|
| `GET /api/config` | anyone | Adds `quota` (bytes per account, or null), `terms` (null, or `{ version, operator, email, termsUrl, privacyUrl }`), `sourceUrl` and `purgeAfterDays`. |
| `GET /api/me` | signed in | Adds `admin` (sees the admin page) and `termsAccepted` (accepted the current terms, or the server asks for none). |
| `GET /api/me/storage` | signed in | `{ use: { images, documents, boards, publications, total, deleted, deletedProjects }, quota }`, in bytes. `documents` is the source library (documents and entries); `boards` holds their history, comments and AI chats; `deleted` is the part of `total` held by `deletedProjects` deleted projects, until they are removed for good (lot 12). |
| `POST /api/me/storage/purge` | signed in | Removes your deleted projects for good now, with their images, comments and published pages (lot 12). Answers `{ projects }`, how many. Cannot be undone. |
| `POST /api/me/terms` | signed in | `{ "version": "..." }` records that you accepted the server's terms. Only the current version is accepted (`INVALID_REQUEST` otherwise). |
| `POST /api/reports` | anyone | `{ "page", "reason", "details", "email" }` reports a published page to the operator. `page` is its address or id; `reason` is one of `REPORT_REASONS` (`core/src/moderation.ts`); `details` is needed for `other`. 5 an hour per address (`RATE_LIMITED`). Only a page that is up, and that you may read, can be reported (`NOT_FOUND` otherwise, as for no page). Answers 201. |
| `GET /api/health/ready` | anyone | `{ ok, diskFree }` when the database answers and the disk has room; 503 `NOT_READY` otherwise. For uptime checks; `/api/health` stays the plain "is the process up". |

The admin routes, under `/api/admin/`, answer 401 without a session and 403 `ADMIN_ONLY` to
anyone whose address is not in `ADMIN_EMAILS`, or is not confirmed. Without SMTP, the
operator confirms theirs by signing in once with a sign-in link, which only the API's log
shows:

| Route | What it does |
|---|---|
| `GET /api/admin/overview` | Accounts, projects, open reports, storage by kind, the disk, and the server's limits. |
| `GET /api/admin/accounts?q=` | The newest 200 accounts matching `q` (address or name), with their storage, last session and suspension; `more` says there are others. |
| `POST /api/admin/accounts/:id/suspend` | `{ "reason" }`: signs the account out everywhere, refuses its sign-ins and MCP tokens, and removes the pages of the projects it owns. Not yourself, nor another admin address (`INVALID_REQUEST`). |
| `POST /api/admin/accounts/:id/unsuspend` | Lets it sign in again. Its removed pages stay removed. |
| `GET /api/admin/reports?all=true` | Reports, open ones first; `all` adds the closed ones. |
| `POST /api/admin/reports/:id/dismiss` | Closes a report and leaves the page up. |
| `POST /api/admin/pages/:id/remove` | The page answers 410 "This page was removed", its pictures 404, it leaves friends' lists, and its open reports close. Its owner cannot publish it again (`PAGE_REMOVED`). |
| `POST /api/admin/pages/:id/restore` | Puts the page back as it was. |

Every published page carries a "Report this page" link to `<APP_URL>/report/<id>`.

## The MCP connector (lot 3)

AI apps (Claude, ChatGPT, anything that takes MCP connectors) reach paperclip at
`<APP_URL>/api/mcp` (Streamable HTTP, the 2026-07-28 protocol and the stateless 2025 one).
It is on when `APP_URL` is HTTPS, or `localhost` while developing, and `MCP` is not `off`.
Better Auth is the OAuth server:

| Route | What it does |
|---|---|
| `GET /.well-known/oauth-protected-resource/api/mcp` | Where an app learns which server signs it in (RFC 9728). `/api/mcp` answers 401 with this address in `WWW-Authenticate`. |
| `GET /.well-known/oauth-authorization-server/api/auth` | The OAuth server's addresses (RFC 8414); also `/api/auth/.well-known/openid-configuration`. |
| `POST /api/auth/oauth2/register` | An app registers itself (RFC 7591, no account needed). Apps may also name themselves by a client metadata document. |
| `GET /api/auth/oauth2/authorize` | Sends the person to `/signin`, then `/consent`, then back to the app with a code. PKCE is required. |
| `POST /api/auth/oauth2/consent` | The consent page's answer. |
| `POST /api/auth/oauth2/token` | Code or refresh token for an access token: a JWT bound to `/api/mcp`, valid one hour. |

Each MCP request is checked for the token (signature, issuer, audience, expiry) and for the
person still having the app connected: `DELETE /api/apps/:clientId` cuts an app off at once,
and removes its refresh tokens. The tools are described in `api/src/mcp/README.md`.

Lot 30: what each call of an app changed on a board can be undone from the project's
activity: `GET /api/projects/:id/activity` gives, on an app's line, `undo` (the calls it can
still undo), and `POST /api/projects/:id/app-runs/undo` (editor) with `{ "runs": [...] }`
(1 to 50) puts back what they changed and is still as they left it, answering
`{ "undone", "kept" }`. Calls undone already, or forgotten by `npm run purge` after
`PURGE_AFTER_DAYS`, answer `NOT_FOUND`.
