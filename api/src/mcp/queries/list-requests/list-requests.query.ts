import type { SessionUser } from '../../../common/session/session-user';

/** The requests for an AI waiting on the capsules of the projects a person can edit (lot 31). */
export class ListRequestsQuery {
  constructor(readonly user: SessionUser) {}
}
