import type { Viewer } from '../../../common/session/session-user';

/** The sources a project cites, for its members. */
export class ListProjectSourcesQuery {
  constructor(
    readonly projectId: string,
    readonly viewer: Viewer,
  ) {}
}
