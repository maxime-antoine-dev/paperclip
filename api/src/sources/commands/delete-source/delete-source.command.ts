import type { SessionUser } from '../../../common/session/session-user';

/** Deletes a source and its document. Capsules that pointed to it keep the dangling id and show it as unavailable. */
export class DeleteSourceCommand {
  constructor(
    readonly user: SessionUser,
    readonly sourceId: string,
  ) {}
}
