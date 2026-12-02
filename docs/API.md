# The API

Every route, with its inputs and answers, is in the OpenAPI file
[api/openapi.json](../api/openapi.json). A running API also shows it at `/api/docs`
(Swagger UI) and `/api/docs-json`. This page covers what the OpenAPI file does not say:
the conventions every route follows, the error codes, the live events, and the account
routes that Better Auth serves.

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
- **Bodies** are JSON objects, up to 10 MB. Image and document uploads are
  `multipart/form-data` with the file in a `file` field. Uploads over the size limit are
  refused from their `Content-Length`, before the body is read.
- **Downloads.** An image never changes once uploaded, so it is cached for a year. A
  document can be replaced, so it carries an `ETag` and answers 304 when it matches.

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
| `INVALID_CHANGE` | 400 | A board operation was refused by core (`OpError`): unknown capsule, bad field, a limit reached. |
| `INVALID_SOURCE` | 400 | A source was refused (`SourceError`), or it has neither a title nor a link. |
| `INVALID_IMPORT` | 400 | An import file or import request was refused (`ImportError`). Nothing was imported. |
| `SIGN_IN_REQUIRED` | 401 | The route needs an account. |
| `CROSS_SITE` | 403 | A write came from another site. |
| `READ_ONLY` | 403 | You can view this project but not change it. |
| `OWNER_ONLY` | 403 | Only the project's owner can do this. |
| `WRONG_ACCOUNT` | 403 | The invitation was sent to another email address than the one you are signed in with. |
| `EMAIL_NOT_VERIFIED` | 403 | Accepting an invitation needs a confirmed email address (only when the server sends email). |
| `NOT_FOUND` | 404 | No such route, image, document, source, invitation or link. |
| `PROJECT_NOT_FOUND` | 404 | The project does not exist, was deleted, or you have no access to it. |
| `ALREADY_MEMBER` | 409 | The person you invite already has access. |
| `INVITE_CLOSED` | 410 | The invitation was accepted, revoked or has expired. |
| `TOO_LARGE` | 413 | The body, image or document is over its limit (`MAX_UPLOAD_MB`, `MAX_DOCUMENT_MB`). |
| `BOARD_FULL` | 413 | The board reached its size limit (5 MB). |
| `UNSUPPORTED_FILE` | 415 | Not an image type the board accepts (PNG, JPEG, GIF, WebP, AVIF; never SVG). |
| `RATE_LIMITED` | 429 | Too many invitations sent in the last hour (40 per person). |
| `SERVER_ERROR` | 500 | Something unexpected went wrong. |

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
| `ping` | empty | Every 25 seconds, to keep proxies from closing the stream. |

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
