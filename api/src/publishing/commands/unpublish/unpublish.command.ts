import type { SessionUser } from '../../../common/session/session-user';

/** Takes the project's piece down: the address answers 410 until it is published again. */
export class UnpublishCommand {
  constructor(
    readonly projectId: string,
    readonly user: SessionUser,
  ) {}
}
