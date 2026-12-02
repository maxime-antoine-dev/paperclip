import type { Viewer } from '../../../common/session/session-user';

export class LeaveProjectCommand {
  constructor(
    readonly projectId: string,
    readonly viewer: Viewer,
  ) {}
}
