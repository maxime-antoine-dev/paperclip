import type { Viewer } from '../../../common/session/session-user';

export class RevokeInviteCommand {
  constructor(
    readonly projectId: string,
    readonly viewer: Viewer,
    readonly inviteId: string,
  ) {}
}
