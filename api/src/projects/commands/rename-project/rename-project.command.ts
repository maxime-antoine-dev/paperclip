import type { Viewer } from '../../../common/session/session-user';

export class RenameProjectCommand {
  constructor(
    readonly projectId: string,
    readonly viewer: Viewer,
    readonly title: unknown,
  ) {}
}
