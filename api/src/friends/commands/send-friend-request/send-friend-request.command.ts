import type { SessionUser } from '../../../common/session/session-user';

/** Asks someone to be your friend: by address, or someone you share a project with (`userId`). */
export class SendFriendRequestCommand {
  constructor(
    readonly user: SessionUser,
    readonly to: { email?: unknown; userId?: unknown },
  ) {}
}
