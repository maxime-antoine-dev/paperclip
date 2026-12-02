import type { Viewer } from '../../../common/session/session-user';

/**
 * A board file, format version 2 (lot 2): the board plus the sources its capsules cite.
 * Your own sources come with your notes; other people's come as their citation only.
 */
export class ExportProjectQuery {
  constructor(
    readonly projectId: string,
    readonly viewer: Viewer,
  ) {}
}
