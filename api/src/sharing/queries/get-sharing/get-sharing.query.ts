import type { Viewer } from '../../../common/session/session-user';

/** The owner's view of who has access. */
export class GetSharingQuery {
  constructor(
    readonly projectId: string,
    readonly viewer: Viewer,
  ) {}
}
