import type { SessionUser } from '../../../common/session/session-user';

/** DELETE /api/projects/:id/chat: your messages and proposals in this project. */
export class ClearChatCommand {
  constructor(
    readonly user: SessionUser,
    readonly projectId: string,
  ) {}
}
