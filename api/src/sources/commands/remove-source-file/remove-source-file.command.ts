import type { SessionUser } from '../../../common/session/session-user';

export class RemoveSourceFileCommand {
  constructor(
    readonly user: SessionUser,
    readonly sourceId: string,
  ) {}
}
