# web

The paperclip web app: React 19, React Router and Vite, installable as a PWA. It talks to
the API only over HTTP. Server state outside the board lives in TanStack Query, and the
board has its own sync engine. The board's rules come from [core](../core/README.md).

## Layout

`web/src/` is Vite's root, and the build goes to `web/dist/`.

| Path | Holds |
|---|---|
| `main.tsx`, `app.tsx`, `index.html` | The entry point, then the routes and the providers (query client, session, toasts). |
| [`pages/`](src/pages) | One file per page: projects, a project (and `/s/:token` share links), sign-in and sign-up, password reset, invitation, settings, the new-project dialog. |
| [`board/`](src/board) | The board, the capsule panel, the share dialog, the trash. |
| [`components/`](src/components) | Small building blocks (`ui.tsx`), the header, the kind and status icons. |
| [`lib/`](src/lib) | The sync engine (`sync.ts`), the session (`session.tsx`), device storage that never throws (`storage.ts`), the service worker and install prompt, the theme, date formatting, and lot 2's library store. |
| [`server/`](src/server) | The typed API client (`client.ts`), the query client and its keys (`query-client.ts`), the generated `schema.d.ts`, and shared calls (`projects.ts`). |
| [`styles/`](src/styles) | `tokens.css`, then `base`, `ui`, `app` and `board`. |
| [`public/`](src/public) | Icons, served at the site root. |

The API client lives in `server/`, not `api/`. Vite serves `src/` at the site root, so a
folder `src/api/` would answer at `/api/...`, and in development the `/api` proxy to the
API (port 8787) would catch the requests for its own modules.

## Calling the API

Everything goes through [`src/server/client.ts`](src/server/client.ts):

- `client`: openapi-fetch, typed from `schema.d.ts`. A path, a parameter or a body the
  API does not have does not compile. Cookies go with every request (same origin).
- `unwrap(request)`: the data, or an `ApiError` with the status, the server's sentence and
  its `code` ([docs/API.md](../docs/API.md)), or a `NetworkError` when the server cannot be
  reached. Branch on the class or on `code`, never on the sentence.
- `formBody(form)`: sends a `FormData` (an image, a document) as the body of a typed call.
- `shareHeaders(token)`: the `x-share-token` header, for someone reading through a share
  link. `EventSource`, images and download links cannot send headers, so they put the
  token in `?share=` instead.
- `errorText(e)`: the sentence to show for any error.

Outside the board, use TanStack Query with `queryClient` from
[`src/server/query-client.ts`](src/server/query-client.ts). It does not retry an
`ApiError` (asking again will not change the server's mind), retries other failures at
most twice, and runs even when the browser says it is offline, so a failure becomes the
page's own offline message. Query keys live in `keys` there (`projects`,
`sharing(projectId)`, `invite(token)`), so a mutation invalidates exactly what it changed.
Add a new key there, not inline.

In [`ShareDialog`](src/board/ShareDialog.tsx), every change goes through one mutation,
`act(run, done)`, and answers with the whole sharing state, which replaces the cached one.
The mutation calls `run` later, so read what you need from the event (`e.target.value`,
`checked`, the trimmed email) into a constant before calling `act`, never inside `run`.

## The board's sync engine

`ProjectSync` ([`src/lib/sync.ts`](src/lib/sync.ts)), one per open project:

- A change is applied on screen at once with core's `applyOp`, and queued with an op id.
  The last server board and the queue are kept in `localStorage`, when someone is signed
  in and not reading through a share link.
- The queue goes to `POST /api/projects/:id/ops` in order, 50 at a time, with `since`. The
  answer's entries are replayed on the copy of the server board, then the queue on top. A
  gap, a replay that fails, or `reset` reloads the whole board.
- Server-Sent Events: `version` pulls the missing entries, `meta` and `access` reload,
  and `deleted` closes the board. It does not listen to `sources` yet.
- Offline, it retries with a backoff from 2 to 60 seconds. A 403 or 404 on sending drops
  the queue and reloads.

## Generated types

`npm run openapi:export` writes `api/openapi.json` from the API, then
`src/server/schema.d.ts` from it. Never edit `schema.d.ts` by hand. `npm run check` runs
`openapi:check`, which fails when either file is behind the API's routes and DTOs, so
commit both with the change.

## Styles

Colours, spacing, type and radii are tokens in
[`src/styles/tokens.css`](src/styles/tokens.css), light by default with a dark theme.
Components and the other stylesheets use the tokens, never raw colours, so a design pass
can swap the tokens.

## Lot notes

- Lot 2's library store and its API calls, [`src/lib/library.ts`](src/lib/library.ts), are
  written but nothing uses them yet, and they were never run. The library page, the source
  picker, dropping files and links, and the import preview are still to be built.
