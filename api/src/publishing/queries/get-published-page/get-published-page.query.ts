import type { SessionUser } from '../../../common/session/session-user';

/**
 * A published piece's page, by the last part of its address ("<id>-<slug>"). Anyone may
 * ask; a piece for friends needs one of them signed in (lot 5).
 */
export class GetPublishedPageQuery {
  constructor(
    readonly ref: string,
    readonly user: SessionUser | null = null,
  ) {}
}
