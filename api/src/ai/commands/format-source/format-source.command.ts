import type { SessionUser } from '../../../common/session/session-user';

/** POST /api/ai/format-source: `{ text }` (a pasted reference or a link) or `{ sourceId }`, and optionally `connectionId`. */
export class FormatSourceCommand {
  constructor(
    readonly user: SessionUser,
    readonly body: Record<string, unknown>,
  ) {}
}
