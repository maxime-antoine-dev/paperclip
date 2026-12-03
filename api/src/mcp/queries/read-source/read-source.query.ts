import type { SessionUser } from '../../../common/session/session-user';

/**
 * A source as an AI app reads it (lot 33): its citation fields, and its document's text by
 * pages (`pages`: "12", "12-14", "3, 7"), or the passages holding some words (`find`).
 * Yours, or one a project you are in cites.
 */
export class ReadSourceQuery {
  constructor(
    readonly user: SessionUser,
    readonly sourceId: string,
    readonly projectId: string | undefined,
    readonly pages: string | undefined,
    readonly find: string | undefined,
  ) {}
}
