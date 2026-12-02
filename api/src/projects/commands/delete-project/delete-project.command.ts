import type { Viewer } from '../../../common/session/session-user';

/** Hides the project for everyone at once. The row and its files stay until a purge job exists (STATUS.md). */
export class DeleteProjectCommand {
  constructor(
    readonly projectId: string,
    readonly viewer: Viewer,
  ) {}
}
