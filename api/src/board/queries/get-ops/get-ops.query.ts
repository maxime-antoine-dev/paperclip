import type { Viewer } from '../../../common/session/session-user';

/** The changes after a version, for a client catching up. */
export class GetOpsQuery {
  constructor(
    readonly projectId: string,
    readonly viewer: Viewer,
    readonly since: unknown,
  ) {}
}
