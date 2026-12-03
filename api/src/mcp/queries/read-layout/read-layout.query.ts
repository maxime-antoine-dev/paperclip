import type { SessionUser } from '../../../common/session/session-user';

/** A project's document styles and page, whole, for an AI app (lot 26). Members only. */
export class ReadLayoutQuery {
  constructor(
    readonly user: SessionUser,
    readonly projectId: string,
  ) {}
}
