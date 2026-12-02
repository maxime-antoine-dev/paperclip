import type { Viewer } from '../../../common/session/session-user';

export class CreateInviteCommand {
  constructor(
    readonly projectId: string,
    readonly viewer: Viewer,
    readonly email: unknown,
    readonly role: unknown,
  ) {}
}
