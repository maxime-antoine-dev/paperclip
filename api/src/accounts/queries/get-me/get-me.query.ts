import type { SessionUser } from '../../../common/session/session-user';

/** Who is signed in, and what the server says about them: admin, terms accepted (lot 7). */
export class GetMeQuery {
  constructor(readonly user: SessionUser) {}
}
