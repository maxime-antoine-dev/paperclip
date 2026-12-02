import type { Viewer } from '../../../common/session/session-user';

/** The document of a source the project cites, for its members, whoever owns the source. */
export class GetProjectSourceDocumentQuery {
  constructor(
    readonly projectId: string,
    readonly viewer: Viewer,
    readonly sourceId: string,
    readonly ifNoneMatch: string | undefined,
  ) {}
}
