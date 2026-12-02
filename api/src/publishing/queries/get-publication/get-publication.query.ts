import type { Viewer } from '../../../common/session/session-user';

/** Whether the project's piece is published, where, and since when. */
export class GetPublicationQuery {
  constructor(
    readonly projectId: string,
    readonly viewer: Viewer,
  ) {}
}
