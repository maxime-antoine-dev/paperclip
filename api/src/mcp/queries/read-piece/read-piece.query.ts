import type { SessionUser } from '../../../common/session/session-user';

/** The piece as Markdown (lot 32), or one section of it, as the Markdown export writes it. Members only. */
export class ReadPieceQuery {
  constructor(
    readonly user: SessionUser,
    readonly projectId: string,
    readonly topicId: string | undefined,
  ) {}
}
