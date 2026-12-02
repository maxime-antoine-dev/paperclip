import type { SessionUser } from '../../../common/session/session-user';

/** Writes a custom prompt: a new one when `promptId` is null, else one of yours. */
export class SavePromptCommand {
  constructor(
    readonly user: SessionUser,
    readonly promptId: string | null,
    readonly body: Record<string, unknown>,
  ) {}
}
