import type { SessionUser } from '../../../common/session/session-user';

/**
 * POST /api/projects/:id/chat: `{ text, connectionId? }`. The answer streams back; `signal`
 * stops it when the person goes away.
 */
export class SendChatMessageCommand {
  constructor(
    readonly user: SessionUser,
    readonly projectId: string,
    readonly body: Record<string, unknown>,
    readonly signal: AbortSignal,
  ) {}
}
