import type { SessionUser } from '../../../common/session/session-user';

/**
 * Runs a writing prompt on a block or a section of a project's piece (lot 4), on the
 * person's own AI: `{ prompt, target: { block } | { topic }, connectionId? }`.
 */
export class WriteAiCommand {
  constructor(
    readonly user: SessionUser,
    readonly projectId: string,
    readonly body: Record<string, unknown>,
  ) {}
}
