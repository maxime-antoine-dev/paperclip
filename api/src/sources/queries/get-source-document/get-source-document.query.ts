import type { SessionUser } from '../../../common/session/session-user';

/** The document of one of your sources. */
export class GetSourceDocumentQuery {
  constructor(
    readonly user: SessionUser,
    readonly sourceId: string,
    readonly ifNoneMatch: string | undefined,
  ) {}
}
