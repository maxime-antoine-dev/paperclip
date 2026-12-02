import type { Viewer } from '../../../common/session/session-user';

/** Comments on a capsule (editors and the owner). */
export class AddCommentCommand {
  constructor(
    readonly projectId: string,
    readonly viewer: Viewer,
    readonly capsuleId: unknown,
    readonly body: unknown,
  ) {}
}
