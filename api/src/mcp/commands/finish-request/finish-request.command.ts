import type { SessionUser } from '../../../common/session/session-user';

/**
 * An AI app finished a request on a capsule (lot 31): it is marked done, and what the app
 * did is left as a comment on the capsule, credited to the app. Editors only.
 */
export class FinishRequestCommand {
  constructor(
    readonly user: SessionUser,
    readonly app: { clientId: string; name: string },
    readonly projectId: string,
    readonly capsuleId: string,
    readonly reply: string,
  ) {}
}
