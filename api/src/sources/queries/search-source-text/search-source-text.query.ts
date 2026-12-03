import type { SessionUser } from '../../../common/session/session-user';

/** The passages of your documents holding every word of `q` (lot 33), one per source, best first. */
export class SearchSourceTextQuery {
  constructor(
    readonly user: SessionUser,
    readonly q: unknown,
  ) {}
}
