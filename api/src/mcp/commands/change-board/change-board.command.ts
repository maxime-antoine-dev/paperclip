import type { SessionUser } from '../../../common/session/session-user';

/**
 * Changes a board on behalf of an AI app connected over MCP. The changes are checked like
 * a chat proposal, then applied at once (the app asked its person before calling), credited
 * to the app, with the person as the account behind it. Editors only.
 */
export class ChangeBoardCommand {
  constructor(
    readonly user: SessionUser,
    readonly app: { clientId: string; name: string },
    readonly projectId: string,
    readonly changes: unknown,
  ) {}
}
