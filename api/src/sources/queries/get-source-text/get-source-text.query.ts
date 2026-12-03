import type { SessionUser } from '../../../common/session/session-user';

/** Where the text of one of your sources' document stands (lot 33): read, why not, or not yet. */
export class GetSourceTextQuery {
  constructor(
    readonly user: SessionUser,
    readonly sourceId: string,
  ) {}
}
