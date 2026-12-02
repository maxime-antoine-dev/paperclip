import type { Viewer } from '../../../common/session/session-user';

/** Changes the text of your own comment. */
export class EditCommentCommand {
  constructor(
    readonly projectId: string,
    readonly viewer: Viewer,
    readonly commentId: string,
    readonly body: unknown,
  ) {}
}
