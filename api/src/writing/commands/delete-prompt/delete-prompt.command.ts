import type { SessionUser } from '../../../common/session/session-user';

/** Deletes one of your prompts. Projects it was shared with no longer offer it. */
export class DeletePromptCommand {
  constructor(
    readonly user: SessionUser,
    readonly promptId: string,
  ) {}
}
