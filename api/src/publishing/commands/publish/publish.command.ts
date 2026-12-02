import type { SessionUser } from '../../../common/session/session-user';

/** Publishes the project's piece, or publishes it again: a new snapshot at the same address. */
export class PublishCommand {
  constructor(
    readonly projectId: string,
    readonly user: SessionUser,
    readonly body: Record<string, unknown>,
  ) {}
}
