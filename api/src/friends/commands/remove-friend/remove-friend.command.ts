import type { SessionUser } from '../../../common/session/session-user';

/** Ends a friendship, for both sides. */
export class RemoveFriendCommand {
  constructor(
    readonly user: SessionUser,
    readonly friendId: string,
  ) {}
}
