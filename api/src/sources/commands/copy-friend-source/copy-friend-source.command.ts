import type { SessionUser } from '../../../common/session/session-user';

/**
 * Copies a friend's source into your library (lot 5), noting whose it was: the citation
 * only, without their notes or their document. A source you already have (same DOI, ISBN
 * or link) is reused instead.
 */
export class CopyFriendSourceCommand {
  constructor(
    readonly user: SessionUser,
    readonly sourceId: string,
  ) {}
}
