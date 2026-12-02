import type { SessionUser } from '../../../common/session/session-user';

/** POST /api/ai/connections: `{ provider, key?, model? }`. */
export class AddConnectionCommand {
  constructor(
    readonly user: SessionUser,
    readonly body: Record<string, unknown>,
  ) {}
}
