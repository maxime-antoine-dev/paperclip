import type { Role } from '@paperclip/core/model';
import type { Viewer } from '../../../common/session/session-user';

/** Fails with the usual 404 or 403 unless the viewer has at least `min` on the project. */
export class CheckProjectAccessQuery {
  constructor(
    readonly projectId: string,
    readonly viewer: Viewer,
    readonly min: Role,
  ) {}
}
