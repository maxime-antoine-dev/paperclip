import type { Viewer } from '../../../common/session/session-user';

export class ApplyOpsCommand {
  constructor(
    readonly projectId: string,
    readonly viewer: Viewer,
    readonly ops: { id: string; op: unknown }[],
    readonly since: unknown,
  ) {}
}
