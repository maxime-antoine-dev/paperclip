import { CommandHandler, type ICommandHandler } from '@nestjs/cqrs';
import { ChartError, cleanChart, type Chart } from '@paperclip/core/charts';
import { extractJson, ImportError } from '@paperclip/core/exchange';
import { ApiError } from '../../../common/api-error';
import { aiError, AiConnectionsService } from '../../ai-connections.service';
import { CHART_SYSTEM, chartDataPrompt } from '../../prompts';
import { ChartAiCommand } from './chart-ai.command';

export type ChartIdea = { chart: Chart; reason: string };
export type ChartAiResult = { charts: ChartIdea[]; model: string };

type Summary = Parameters<typeof chartDataPrompt>[0];

const isObj = (v: unknown): v is Record<string, unknown> => typeof v === 'object' && v !== null && !Array.isArray(v);

/** The summary the browser sends, checked: its shape, and small enough to send on. */
function summaryOf(raw: unknown): Summary {
  const bad = () => new ApiError('INVALID_REQUEST', 'Send the summary of the data (its columns and a few rows).');
  if (!isObj(raw) || typeof raw.rows !== 'number' || !Array.isArray(raw.columns) || !Array.isArray(raw.sample)) throw bad();
  if (!raw.columns.length || raw.columns.length > 100 || raw.sample.length > 30) throw bad();
  if (JSON.stringify(raw).length > 60_000) throw new ApiError('INVALID_REQUEST', 'The summary of the data is too large.');
  const columns = raw.columns.map((c) => {
    if (!isObj(c) || typeof c.name !== 'string' || typeof c.type !== 'string') throw bad();
    return {
      name: c.name.slice(0, 130), type: c.type.slice(0, 10), empty: Number(c.empty) || 0, distinct: Number(c.distinct) || 0,
      min: c.min, max: c.max, examples: Array.isArray(c.examples) ? c.examples.slice(0, 8) : [],
    };
  });
  return { rows: raw.rows, columns, sample: raw.sample.filter(Array.isArray).map((r) => (r as unknown[]).slice(0, 100)) };
}

/**
 * Charts from an AI (lot 8), on the person's own AI: two or three that suit the data, or one
 * chart changed as asked. The AI sees the column summary and a few rows, never the file.
 * Its charts are checked like any other; one that does not read is dropped. Nothing is
 * saved: the graph maker shows them to accept.
 */
@CommandHandler(ChartAiCommand)
export class ChartAiHandler implements ICommandHandler<ChartAiCommand, ChartAiResult> {
  constructor(private readonly connections: AiConnectionsService) {}

  async execute({ user, body }: ChartAiCommand): Promise<ChartAiResult> {
    const summary = summaryOf(body.summary);
    let current: Chart | null = null;
    let prompt = chartDataPrompt(summary);
    if (body.mode === 'change') {
      const ask = typeof body.ask === 'string' ? body.ask.trim() : '';
      if (!ask) throw new ApiError('INVALID_REQUEST', 'Say what to change.');
      if (ask.length > 1000) throw new ApiError('INVALID_REQUEST', 'Say it in at most 1000 characters.');
      try {
        current = cleanChart(body.chart);
      } catch (e) {
        if (e instanceof ChartError) throw new ApiError('INVALID_REQUEST', `The chart: ${e.message}`);
        throw e;
      }
      const { read: _read, ...shown } = current;
      prompt += `\n\nThe chart now:\n${JSON.stringify(shown)}\n\nChange it as asked, keeping the rest. Answer {"chart": {the whole chart}, "reason": "one sentence on what changed"}.\nAsked:\n<<<\n${ask}\n>>>`;
    } else if (body.mode === 'suggest') {
      prompt += '\n\nPropose two or three charts that suit this data, the best first, each different. Answer {"charts": [{"chart": {...}, "reason": "one sentence: why this chart"}]}.';
    } else {
      throw new ApiError('INVALID_REQUEST', 'Say "suggest" or "change".');
    }

    const { row, ai } = await this.connections.resolve(user.id, typeof body.connectionId === 'string' ? body.connectionId : null);
    let answer: string;
    try {
      answer = await ai.json({ system: CHART_SYSTEM, prompt, signal: AbortSignal.timeout(120_000) });
    } catch (e) {
      throw aiError(e);
    }
    await this.connections.touch(row.id);

    let raw: unknown;
    try {
      raw = extractJson(answer);
    } catch (e) {
      if (e instanceof ImportError) throw new ApiError('AI_BAD_REQUEST', `The AI's answer could not be read: ${e.message}`);
      throw e;
    }
    const ideas: unknown[] = isObj(raw) && Array.isArray(raw.charts) ? raw.charts : isObj(raw) && isObj(raw.chart) ? [raw] : Array.isArray(raw) ? raw : [];
    const charts: ChartIdea[] = [];
    const problems: string[] = [];
    for (const idea of ideas.slice(0, 3)) {
      const chart = isObj(idea) && isObj(idea.chart) ? idea.chart : idea;
      try {
        const clean = cleanChart(isObj(chart) ? { ...chart, read: current?.read ?? {}, steps: chart.steps ?? current?.steps ?? [] } : chart);
        charts.push({ chart: clean, reason: isObj(idea) && typeof idea.reason === 'string' ? idea.reason.slice(0, 300) : '' });
      } catch (e) {
        if (!(e instanceof ChartError)) throw e;
        problems.push(e.message);
      }
    }
    if (!charts.length) throw new ApiError('AI_BAD_REQUEST', `The AI's chart${ideas.length > 1 ? 's' : ''} could not be used${problems.length ? `: ${problems[0]}` : '.'}`);
    return { charts, model: row.model };
  }
}
