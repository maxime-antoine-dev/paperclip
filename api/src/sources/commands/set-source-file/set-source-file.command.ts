import type { SessionUser } from '../../../common/session/session-user';
import type { UploadedFileData } from '../../../common/uploads/file-upload.interceptor';

/** Attaches or replaces the document of a source. */
export class SetSourceFileCommand {
  constructor(
    readonly user: SessionUser,
    readonly sourceId: string,
    readonly file: UploadedFileData | undefined,
  ) {}
}
