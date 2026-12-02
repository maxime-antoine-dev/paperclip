import type { SessionUser } from '../../../common/session/session-user';

/** What your friends shared with you, or published publicly, newest first (lot 5). */
export class ListFriendArticlesQuery {
  constructor(readonly user: SessionUser) {}
}
