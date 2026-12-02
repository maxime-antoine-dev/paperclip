import type { SessionUser } from '../../../common/session/session-user';
import type { UploadedFileData } from '../../../common/uploads/file-upload.interceptor';

/**
 * Adds a source, from JSON `{source, reuse}` or from a form with `file`, `source` (JSON
 * text) and `reuse`. With reuse, a source you already have (same DOI, ISBN, link or
 * identical file) is returned instead of a copy: that is what dropping the same document
 * twice does.
 */
export class AddSourceCommand {
  constructor(
    readonly user: SessionUser,
    readonly body: Record<string, unknown>,
    readonly form: boolean,
    readonly file: UploadedFileData | undefined,
  ) {}
}
