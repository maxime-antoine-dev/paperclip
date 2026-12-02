import type { SessionUser } from '../../../common/session/session-user';

/**
 * A board as an AI app reads it: the outline (topics, capsules cut short, the sources they
 * cite), or, given capsule ids, those capsules in full. Members only.
 */
export class ReadBoardQuery {
  constructor(
    readonly user: SessionUser,
    readonly projectId: string,
    readonly capsuleIds: string[] | undefined,
  ) {}
}
