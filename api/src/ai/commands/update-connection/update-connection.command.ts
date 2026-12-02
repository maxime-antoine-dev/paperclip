import type { SessionUser } from '../../../common/session/session-user';

/** PATCH /api/ai/connections/:id: `{ model?, isDefault?, key? }`. */
export class UpdateConnectionCommand {
  constructor(
    readonly user: SessionUser,
    readonly id: string,
    readonly body: Record<string, unknown>,
  ) {}
}
