import type { SessionUser } from '../../../common/session/session-user';

export class JoinViaLinkCommand {
  constructor(
    readonly token: string,
    readonly user: SessionUser,
  ) {}
}
