import type { SessionUser } from '../../../common/session/session-user';

/** Accepts a friend request sent to you. */
export class AcceptFriendRequestCommand {
  constructor(
    readonly user: SessionUser,
    readonly requestId: string,
  ) {}
}
