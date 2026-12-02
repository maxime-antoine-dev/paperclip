import type { Viewer } from '../../../common/session/session-user';

/** Marks a comment resolved, or open again (editors and the owner). */
export class ResolveCommentCommand {
  constructor(
    readonly projectId: string,
    readonly viewer: Viewer,
    readonly commentId: string,
    readonly resolved: unknown,
  ) {}
}
