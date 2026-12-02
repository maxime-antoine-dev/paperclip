import type { Viewer } from '../../../common/session/session-user';

/** Makes another member the owner; the owner becomes an editor (lot 5). */
export class TransferOwnershipCommand {
  constructor(
    readonly projectId: string,
    readonly viewer: Viewer,
    readonly userId: string,
  ) {}
}
