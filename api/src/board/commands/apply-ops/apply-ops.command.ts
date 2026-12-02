import type { Actor } from '@paperclip/core/model';
import type { Viewer } from '../../../common/session/session-user';

export class ApplyOpsCommand {
  constructor(
    readonly projectId: string,
    readonly viewer: Viewer,
    readonly ops: { id: string; op: unknown }[],
    readonly since: unknown,
    /**
     * Who the changes are credited to, when not the signed-in person: an AI whose proposal
     * they accepted, or an AI app connected through MCP (lot 3). The person stays recorded
     * as the account behind them.
     */
    readonly actor?: Actor,
  ) {}
}
