import type { SessionUser } from '../../../common/session/session-user';

/** GET /api/projects/:id/chat. */
export class GetChatQuery {
  constructor(
    readonly user: SessionUser,
    readonly projectId: string,
  ) {}
}
