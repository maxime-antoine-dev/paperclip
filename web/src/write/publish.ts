// Publishing (lot 9), the browser's part. The server assembles the piece from the board
// itself; what only the browser can make is each chart as the editor shows it: the table
// it draws (after its steps, with only the columns it uses) and a still picture, in the
// light theme, for readers without scripts and for link previews.

import { drawChart, TABLE_ROWS } from '@paperclip/core/chart-option';
import type { Chart } from '@paperclip/core/charts';
import type { Table } from '@paperclip/core/data';
import { chartColumns, PUBLISH_LIMITS } from '@paperclip/core/publishing';
import type { Piece } from '@paperclip/core/writing';
import { isDataSource, loadDocumentBytes, prepare } from '../charts/dataset.ts';
import { pngOf, svgOf } from '../charts/echarts.ts';
import { lightChartTheme } from '../charts/theme.ts';
import { bytes } from '../lib/format.ts';
import { t } from '../lib/i18n.ts';
import type { ExportContext } from './export.ts';

/** The still picture: the size of a download, at one and a half times for sharp screens. */
const STILL = { width: 960, height: 600, scale: 1.5 };

export type PublishedChart = { capsuleId: string; table: Table; still: string | null };
/** A chart left out of the publish, and why: the page says it could not be drawn. */
export type LeftOut = { name: string; reason: string };

/** Only the columns the chart draws: the rest of the data stays private. */
export function drawnTable(chart: Chart, table: Table): Table {
  const at = chartColumns(chart, table).map((name) => table.columns.findIndex((c) => c.name === name)).filter((i) => i >= 0);
  return { columns: at.map((i) => table.columns[i]), rows: table.rows.map((r) => at.map((i) => r[i])) };
}

async function base64(blob: Blob): Promise<string> {
  const bytes = new Uint8Array(await blob.arrayBuffer());
  let s = '';
  for (let i = 0; i < bytes.length; i += 0x8000) s += String.fromCharCode(...bytes.subarray(i, i + 0x8000));
  return btoa(s);
}

const sizeOf = (c: PublishedChart) => new Blob([JSON.stringify(c)]).size;

/**
 * Every chart of the piece, ready to publish, within the server's limits. A chart that
 * cannot be drawn, or is over a limit, is left out and named with its reason: the page
 * then says it could not be drawn. When the whole is too large for one request, the
 * largest still pictures are left out first (readers with scripts never see them).
 */
export async function publishedCharts(piece: Piece, ctx: ExportContext): Promise<{ charts: PublishedChart[]; failed: LeftOut[]; withoutStill: number }> {
  const charts: PublishedChart[] = [];
  const failed: LeftOut[] = [];
  const theme = lightChartTheme();
  for (const b of piece.sections.flatMap((s) => s.blocks)) {
    const chart = b.capsule.chart;
    if (b.figure?.kind !== 'chart' || !chart) continue;
    const name = chart.title || b.capsule.title;
    if (charts.length >= PUBLISH_LIMITS.charts) { failed.push({ name, reason: t('a piece publishes {n} charts at most', { n: PUBLISH_LIMITS.charts }) }); continue; }
    try {
      const source = b.capsule.sourceId ? ctx.sources.get(b.capsule.sourceId) : undefined;
      if (!source || !isDataSource(source) || !source.file) throw new Error(t('its data is not available'));
      const prepared = prepare(await loadDocumentBytes(source, ctx.via(source.id)), source.file, chart.read, chart.steps);
      if (!prepared.ok) throw new Error(prepared.error);
      let table = drawnTable(chart, prepared.table);
      // A table chart shows its first rows; the others draw every row, within a limit.
      if (chart.kind === 'table') table = { ...table, rows: table.rows.slice(0, TABLE_ROWS) };
      else if (table.rows.length > PUBLISH_LIMITS.rows) {
        throw new Error(t('it draws {n} rows, over {max}: filter or group them in its steps', { n: table.rows.length.toLocaleString(), max: PUBLISH_LIMITS.rows.toLocaleString() }));
      }
      const drawn = drawChart(chart, table, theme);
      if (drawn.type === 'problems') throw new Error(drawn.problems[0]);
      let still: string | null = null;
      if (drawn.type === 'echarts') {
        // The page writes the title above the chart: the picture has none, like the live chart.
        const svg = await svgOf({ ...drawn.option, backgroundColor: theme.surface }, STILL.width, STILL.height);
        const png = await pngOf(svg, STILL.width, STILL.height, STILL.scale);
        if (png.size <= PUBLISH_LIMITS.stillBytes) still = await base64(png);
      }
      charts.push({ capsuleId: b.capsule.id, table, still });
    } catch (e) {
      failed.push({ name, reason: e instanceof Error ? e.message : t('it could not be drawn') });
    }
  }
  // Within one request: the largest stills go first, then the charts cannot all go.
  let total = charts.reduce((n, c) => n + sizeOf(c), 0);
  let withoutStill = 0;
  for (const c of [...charts].filter((x) => x.still).sort((a, b) => b.still!.length - a.still!.length)) {
    if (total <= PUBLISH_LIMITS.bodyBytes) break;
    total -= c.still!.length;
    c.still = null;
    withoutStill += 1;
  }
  if (total > PUBLISH_LIMITS.bodyBytes) {
    throw new Error(t("The charts' data is too large to publish at once ({size}, over {max}): filter or group the largest tables in their steps.", { size: bytes(total), max: bytes(PUBLISH_LIMITS.bodyBytes) }));
  }
  return { charts, failed, withoutStill };
}
