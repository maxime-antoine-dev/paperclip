import type { Viewer } from '../../../common/session/session-user';

/** A project with its whole board and version, for the board page. */
export class GetProjectQuery {
  constructor(
    readonly projectId: string,
    readonly viewer: Viewer,
  ) {}
}
