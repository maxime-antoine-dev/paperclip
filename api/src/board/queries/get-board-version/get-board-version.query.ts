import type { Viewer } from '../../../common/session/session-user';

/** Checks that the viewer may watch a project, and returns its version: the first live event. */
export class GetBoardVersionQuery {
  constructor(
    readonly projectId: string,
    readonly viewer: Viewer,
  ) {}
}
