import type { Viewer } from '../../../common/session/session-user';

/**
 * Undoes some calls of AI apps on a board (lot 30), newest first: what each changed and is
 * still as it left it goes back; the rest is kept. Editors only; credited to the person.
 */
export class UndoAppRunsCommand {
  constructor(
    readonly projectId: string,
    readonly viewer: Viewer,
    readonly runs: unknown,
  ) {}
}
