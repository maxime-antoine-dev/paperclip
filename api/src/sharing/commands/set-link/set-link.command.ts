import type { Viewer } from '../../../common/session/session-user';

/** null turns link sharing off (people who joined through it lose access); a role turns it on or changes it. */
export class SetLinkCommand {
  constructor(
    readonly projectId: string,
    readonly viewer: Viewer,
    readonly role: unknown,
  ) {}
}
