import type { SessionUser } from '../../../common/session/session-user';

/**
 * One of the person's writing prompts (lot 4) filled for a block, a section or the whole
 * piece, with how to give the answer back, for an AI app to run itself (lot 32).
 */
export class WritingBriefQuery {
  constructor(
    readonly user: SessionUser,
    readonly projectId: string,
    readonly promptId: string,
    readonly target: { capsuleId?: string; topicId?: string },
    readonly ask: string | undefined,
  ) {}
}
