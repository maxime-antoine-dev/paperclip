# uploads

Images in capsules. It owns storing an image for a project and serving it to people with
access. A capsule refers to an image as `file:<id>` in its `image` field, which belongs to
the board ([board](../board/README.md)). Documents of the source library are not uploads:
they belong to [sources](../sources/README.md).

## Routes

| Method | Path | Who | Dispatches |
|---|---|---|---|
| `POST` | `/api/projects/:id/files` | editor, checked by `ProjectRoleGuard('editor')` | `UploadImageCommand` |
| `GET` | `/api/projects/:id/files/:fileId` | viewer | `GetImageQuery` |

The upload is a form with one `file` field. It answers 201 with `{ id, ref, name }`, where
`ref` is `file:<id>`.

## Commands

- `UploadImageCommand`: checks the image, records it, and writes it to disk.

## Queries

- `GetImageQuery`: the image's bytes and type, for a project the viewer can open.

## Tables

| Entity | Table | Notes |
|---|---|---|
| `UploadEntity` | `upload` | Cascades from `project`; `user_id` becomes null when the uploader's account goes. Indexed by project. |

The bytes are on disk at `DATA_DIR/uploads/<project id>/<id>`.

## Rules

- **Access before the body.** `ProjectRoleGuard('editor')` checks the role before the form
  is read, so nobody without access makes the server read a file. The handler checks
  again. ([`uploads.controller.ts`](uploads.controller.ts))
- **Images only:** PNG, JPEG, GIF, WebP and AVIF, by the type the browser declares. SVG is
  refused, because it can carry scripts. ([`image-types.ts`](image-types.ts))
- **Size.** An image over `MAX_UPLOAD_MB` (10) is a 413 `TOO_LARGE`: by its
  `Content-Length` before reading, then while reading, then once more in the handler.
- **Quota** (lot 7). The image counts against the project owner's storage, not the
  uploader's: 413 `QUOTA_EXCEEDED` when it would take them over `QUOTA_MB`
  ([quota](../quota/README.md)).
- **The row first, then the file.** The row is inserted in a transaction, and the file is
  written after it, outside.
  ([`commands/upload-image/upload-image.handler.ts`](commands/upload-image/upload-image.handler.ts))
- The file name is kept, cut to 200 characters, with anything other than ASCII letters,
  digits, `_`, `.`, `-` and spaces turned into `_`.
- An image is served only through the project it belongs to, with
  `Cache-Control: private, max-age=31536000, immutable` (an image never changes), and
  `nosniff` like every response.
  ([`queries/get-image/get-image.handler.ts`](queries/get-image/get-image.handler.ts))
- Nothing removes an image when a capsule drops it. The project's folder goes when the
  project is purged, `PURGE_AFTER_DAYS` after it was deleted (lot 7,
  [projects](../projects/README.md)), or when its owner's account is deleted
  ([accounts](../accounts/README.md)).

## Lot notes

- Since lot 2, an image over the limit is refused before its body is read. In lot 1 it was
  read first.
