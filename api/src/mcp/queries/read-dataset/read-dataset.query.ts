import type { SessionUser } from '../../../common/session/session-user';

/** The columns, types and first rows of a table, for an AI app choosing a chart (lot 25). */
export class ReadDatasetQuery {
  constructor(
    readonly user: SessionUser,
    readonly sourceId: string,
    readonly projectId: string | undefined,
  ) {}
}
