import type { SessionUser } from '../../../common/session/session-user';

/** What a share link opens, and the visitor's own role if they are already a member. */
export class GetShareLinkQuery {
  constructor(
    readonly token: string,
    readonly user: SessionUser | null,
  ) {}
}
