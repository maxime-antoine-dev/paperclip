import type { Viewer } from '../../../common/session/session-user';

export class SetMemberRoleCommand {
  constructor(
    readonly projectId: string,
    readonly viewer: Viewer,
    readonly userId: string,
    readonly role: unknown,
  ) {}
}
