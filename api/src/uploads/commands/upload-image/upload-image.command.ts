import type { Viewer } from '../../../common/session/session-user';
import type { UploadedFileData } from '../../../common/uploads/file-upload.interceptor';

/** An image for a capsule. The board refers to it as `file:<id>`. */
export class UploadImageCommand {
  constructor(
    readonly projectId: string,
    readonly viewer: Viewer,
    readonly file: UploadedFileData | undefined,
  ) {}
}
