import type { SessionUser } from '../../../common/session/session-user';
import type { FileRef } from '../../file-ref';

/** A picture for a capsule, fetched from a link an AI app gives, credited to the app (lot 25). Editors only. */
export class AddImageCommand {
  constructor(
    readonly user: SessionUser,
    readonly app: { clientId: string; name: string },
    readonly projectId: string,
    readonly capsuleId: string,
    readonly file: FileRef,
  ) {}
}
