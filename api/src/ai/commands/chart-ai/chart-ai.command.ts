import type { SessionUser } from '../../../common/session/session-user';

/**
 * POST /api/ai/chart (lot 8): `{ mode: "suggest", summary }` for charts that suit the data,
 * or `{ mode: "change", summary, chart, ask }` to change a chart as asked in words.
 * `summary` is core's summarizeTable of the data as read, before any step (the AI's steps
 * start from there); optionally `connectionId`.
 */
export class ChartAiCommand {
  constructor(
    readonly user: SessionUser,
    readonly body: Record<string, unknown>,
  ) {}
}
