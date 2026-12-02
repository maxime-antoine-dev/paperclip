import type { SessionUser } from '../../../common/session/session-user';

/** POST /api/projects/:id/chat/proposals/:pid: `{ accept: boolean }`. */
export class DecideProposalCommand {
  constructor(
    readonly user: SessionUser,
    readonly projectId: string,
    readonly proposalId: string,
    /** Checked by the handler: true or false, nothing else. */
    readonly accept: unknown,
  ) {}
}
