import { CommandBus, CommandHandler, type ICommandHandler } from '@nestjs/cqrs';
import { ChartError, chartProblems, cleanChart, type Chart } from '@paperclip/core/charts';
import { runSteps } from '@paperclip/core/steps';
import { ApiError } from '../../../common/api-error';
import { DatasetReader, readTable } from '../../dataset-reader.service';
import { ChangeBoardCommand } from '../change-board/change-board.command';
import type { ChangeBoardResult } from '../change-board/change-board.handler';
import { MakeChartCommand } from './make-chart.command';

const isObj = (v: unknown): v is Record<string, unknown> => typeof v === 'object' && v !== null && !Array.isArray(v);

/**
 * Checks the chart as the graph maker would draw it: the table read with the chart's
 * settings, its steps run, and every column the chart names present and of a type that
 * fits. A problem is answered with the columns there are, so the app can correct itself.
 * Then the capsule takes the chart and cites the table, through change_board's checked change.
 */
@CommandHandler(MakeChartCommand)
export class MakeChartHandler implements ICommandHandler<MakeChartCommand, ChangeBoardResult> {
  constructor(
    private readonly datasets: DatasetReader,
    private readonly commands: CommandBus,
  ) {}

  async execute({ user, app, projectId, capsuleId, sourceId, chart: raw }: MakeChartCommand): Promise<ChangeBoardResult> {
    let chart: Chart;
    try {
      chart = cleanChart(isObj(raw) ? { read: {}, steps: [], ...raw } : raw);
    } catch (e) {
      if (e instanceof ChartError) throw new ApiError('INVALID_REQUEST', `The chart: ${e.message}`);
      throw e;
    }
    const { data, format } = await this.datasets.read(user, sourceId, projectId);
    const read = readTable(new Uint8Array(data), format, chart.read);
    const ran = runSteps(read.table, chart.steps, { decimal: read.used.decimal, dates: read.used.dates });
    const problems = [
      ...ran.problems.map((p) => `Step ${p.step + 1}: ${p.message}`),
      ...(ran.problems.length ? [] : chartProblems(chart, ran.table)),
    ];
    if (problems.length) {
      const columns = ran.table.columns.map((c) => `${JSON.stringify(c.name)} (${c.type})`).join(', ');
      throw new ApiError('INVALID_REQUEST', `The chart does not fit the table:\n${problems.map((p) => `- ${p}`).join('\n')}\nIts columns${chart.steps.length && !ran.problems.length ? ', after the steps,' : ''} are: ${columns}.`);
    }
    return this.commands.execute<ChangeBoardCommand, ChangeBoardResult>(
      new ChangeBoardCommand(user, app, projectId, [{ op: 'updateCapsule', id: capsuleId, patch: { chart, sourceId } }]),
    );
  }
}
