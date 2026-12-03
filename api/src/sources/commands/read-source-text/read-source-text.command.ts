import type { SessionUser } from '../../../common/session/session-user';

/**
 * Reads a source's document now if its text is not read yet (lot 33): a document stored
 * before lot 33, or one asked for before its turn. Yours, or one a project you are in
 * cites (`projectId`), as its document is served.
 */
export class ReadSourceTextCommand {
  constructor(
    readonly user: SessionUser,
    readonly sourceId: string,
    readonly projectId?: string,
  ) {}
}
