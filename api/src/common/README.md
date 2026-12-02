# common

What every module shares: the error type and the filter that renders errors, the HTTP
middleware, validation, who is asking (session and share token), file uploads and
downloads, and ids. It has no routes, commands or tables. `config/` is described at the
end of this page.

## Pieces

| File | What it holds |
|---|---|
| [`api-error.ts`](api-error.ts) | `ApiError(code, message)` and `ERROR_CODES`, each code with its status. Clients branch on `code` ([docs/API.md](../../../docs/API.md)). |
| [`filters/all-exceptions.filter.ts`](filters/all-exceptions.filter.ts) | Turns anything thrown into `{ error, code }`. |
| [`http/security.ts`](http/security.ts) | The security headers, and the same-origin check on writes. |
| [`http/validation.ts`](http/validation.ts) | The validation pipe, and `JsonObjectBodyPipe`. |
| [`session/`](session) | The session middleware, `@CurrentUser()`, `@Viewer()`, `SignedInGuard`, and the `SessionUser` and `Viewer` types. |
| [`uploads/file-upload.interceptor.ts`](uploads/file-upload.interceptor.ts) | `FileUpload(limit, what)`: reads one `file` field into memory. |
| [`file-download.ts`](file-download.ts) | `FileDownload`, what a query returns for a file, and `sendFile`. |
| [`ids.ts`](ids.ts) | `serverId(prefix)` (96 random bits), `secretToken()` (192 bits), `sha256`, `nowIso`. |
| [`dto/`](dto) | `ErrorDto` and `OkDto`. |

## Rules

- **Controllers only dispatch.** In a `*.controller.ts`, ESLint's `no-restricted-imports`
  refuses any `*.service` import ([`api/eslint.config.mjs`](../../eslint.config.mjs)). The
  one exception, `board/live-events.controller.ts`, is listed there with its reason.
  [`controllers-dispatch.guardrail.spec.ts`](controllers-dispatch.guardrail.spec.ts) fails
  on an inline disable of that rule, and on a controller that names `DataSource`,
  `EntityManager` or a repository.
- **Errors.** An `ApiError` keeps its code and sentence. Core's `OpError`, `SourceError`
  and `ImportError` become `INVALID_CHANGE`, `INVALID_SOURCE` and `INVALID_IMPORT` (400).
  Bad JSON is `INVALID_JSON`, a body over the limit `TOO_LARGE`, an unknown route
  `NOT_FOUND`, any other 4xx `INVALID_REQUEST`. Anything else is a 500 `SERVER_ERROR`,
  logged with its stack and never shown.
  ([`filters/all-exceptions.filter.ts`](filters/all-exceptions.filter.ts))
- **Same-origin writes.** A request under `/api/` other than `GET`, `HEAD` or `OPTIONS`,
  whose `Origin` header is not `APP_URL`'s origin, gets 403 `CROSS_SITE` before any route
  runs, Better Auth's included. A request with no `Origin` passes.
  ([`http/security.ts`](http/security.ts))
- **Headers** on every response: `X-Content-Type-Options: nosniff`,
  `Referrer-Policy: strict-origin-when-cross-origin` and `X-Frame-Options: DENY`.
- **Bodies.** A JSON body must be an object (`INVALID_REQUEST` otherwise). A DTO error
  answers the first class-validator message, depth first. Unknown fields are allowed,
  because core checks ops, sources and imports itself. ([`http/validation.ts`](http/validation.ts))
- **Who is asking.** The session middleware reads the Better Auth session once per
  `/api/` request into `req.sessionUser`. `@CurrentUser()` answers 401 `SIGN_IN_REQUIRED`
  when nobody is signed in. `@Viewer()` gives the user, or null, and the share token, from
  the `x-share-token` header or `?share=`. Project roles are checked in the handlers, by
  `ProjectAccessService` ([projects](../projects/README.md)).
- **Files.** `FileUpload` refuses a body whose `Content-Length` is over the limit plus
  1 MB before reading it, then stops reading once the file passes the limit (413
  `TOO_LARGE`). A route that takes a file puts `SignedInGuard` or `ProjectRoleGuard` in
  front, so nobody without access makes the server read one.

## Around the modules

[`../app.factory.ts`](../app.factory.ts) builds the HTTP app, the same for `main.ts`, the
tests and the OpenAPI export. In order: the security headers, the same-origin check,
Better Auth on `/api/auth/*`, the JSON body parser (10 MB), the session middleware, then
Nest with the global prefix `api`, the exception filter and the pipes.
[`../openapi/`](../openapi) serves Swagger UI at `/api/docs` and writes `api/openapi.json`
(`npm run openapi:export`; with `--check`, it fails when the file is stale).

## config

[`../config/config.ts`](../config/config.ts) reads the environment once, in `loadConfig`.
Every variable is optional; the [README](../../../README.md#configuration) lists them.
[`../config/config.module.ts`](../config/config.module.ts) provides the result as `CONFIG`
to every module. It is built per app, so the tests can run several apps with different
settings side by side.

- `AUTH_SECRET` (or `BETTER_AUTH_SECRET`) signs sessions. Without it, a secret is
  generated once into `DATA_DIR/secret`, with mode 0600.
- `DATABASE_FILE` (default `paperclip.db` in `DATA_DIR`, or `:memory:`) and
  `PAPERCLIP_TESTING=true` (no sign-in rate limits, no printed mail) are for tooling and
  tests, and are not in the README's table.
- `MAX_DOCUMENT_MB` (lot 2, default 30) limits library documents, next to `MAX_UPLOAD_MB`
  (default 10) for images.
