import type { SessionUser } from '../../../common/session/session-user';

/** DELETE /api/ai/connections/:id: the key goes with it. */
export class RemoveConnectionCommand {
  constructor(
    readonly user: SessionUser,
    readonly id: string,
  ) {}
}
