import type { SessionUser } from '../../../common/session/session-user';

/** Your prompts, and with `projectId`, the prompts others shared with that project. */
export class ListPromptsQuery {
  constructor(
    readonly user: SessionUser,
    readonly projectId: string | null,
  ) {}
}
