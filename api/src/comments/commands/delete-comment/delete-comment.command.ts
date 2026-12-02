import type { Viewer } from '../../../common/session/session-user';

/** Deletes a comment: its author, or the project's owner. */
export class DeleteCommentCommand {
  constructor(
    readonly projectId: string,
    readonly viewer: Viewer,
    readonly commentId: string,
  ) {}
}
