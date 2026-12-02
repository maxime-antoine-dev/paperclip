import type { Viewer } from '../../../common/session/session-user';

export class RemoveMemberCommand {
  constructor(
    readonly projectId: string,
    readonly viewer: Viewer,
    readonly userId: string,
  ) {}
}
