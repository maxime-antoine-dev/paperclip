import type { Viewer } from '../../../common/session/session-user';

/** Every comment of a project, oldest first: everyone with access reads them. */
export class ListCommentsQuery {
  constructor(
    readonly projectId: string,
    readonly viewer: Viewer,
  ) {}
}
