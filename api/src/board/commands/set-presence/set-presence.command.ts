import type { Viewer } from '../../../common/session/session-user';

/** Says which capsule you have open, and in which view, on one of your open streams (lot 5). */
export class SetPresenceCommand {
  constructor(
    readonly projectId: string,
    readonly viewer: Viewer,
    readonly connection: unknown,
    readonly capsuleId: unknown,
    readonly view: unknown,
  ) {}
}
