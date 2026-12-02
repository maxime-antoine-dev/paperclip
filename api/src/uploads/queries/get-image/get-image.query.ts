import type { Viewer } from '../../../common/session/session-user';

export class GetImageQuery {
  constructor(
    readonly projectId: string,
    readonly viewer: Viewer,
    readonly fileId: string,
  ) {}
}
