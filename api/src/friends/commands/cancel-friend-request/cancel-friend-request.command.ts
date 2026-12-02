import type { SessionUser } from '../../../common/session/session-user';

/** Cancels a friend request you sent, or declines one sent to you. */
export class CancelFriendRequestCommand {
  constructor(
    readonly user: SessionUser,
    readonly requestId: string,
  ) {}
}
