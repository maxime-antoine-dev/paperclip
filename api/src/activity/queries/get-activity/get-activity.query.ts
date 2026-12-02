import type { Viewer } from '../../../common/session/session-user';

/** A project's recent activity, newest first (lot 5). Everyone with access sees it. */
export class GetActivityQuery {
  constructor(
    readonly projectId: string,
    readonly viewer: Viewer,
  ) {}
}
