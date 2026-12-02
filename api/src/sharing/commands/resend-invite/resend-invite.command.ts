import type { Viewer } from '../../../common/session/session-user';

export class ResendInviteCommand {
  constructor(
    readonly projectId: string,
    readonly viewer: Viewer,
    readonly inviteId: string,
  ) {}
}
