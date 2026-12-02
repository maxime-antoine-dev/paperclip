import type { SessionUser } from '../../../common/session/session-user';

/** Your friends, the requests waiting on either side, and people you could ask. */
export class ListFriendsQuery {
  constructor(readonly user: SessionUser) {}
}
