import type { SessionUser } from '../../../common/session/session-user';

export class AcceptInviteCommand {
  constructor(
    readonly token: string,
    readonly user: SessionUser,
  ) {}
}
