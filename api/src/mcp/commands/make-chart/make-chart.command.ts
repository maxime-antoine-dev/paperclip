import type { SessionUser } from '../../../common/session/session-user';

/**
 * A chart on a capsule, drawn from a table of the library, credited to the AI app (lot 25).
 * The chart is checked against the table first. Editors only.
 */
export class MakeChartCommand {
  constructor(
    readonly user: SessionUser,
    readonly app: { clientId: string; name: string },
    readonly projectId: string,
    readonly capsuleId: string,
    readonly sourceId: string,
    readonly chart: unknown,
  ) {}
}
