// A chart as people read it (lot 8): its title, the drawing (interactive: hover, zoom, a
// legend to hide series), the source it comes from, what to know about the data, the data
// itself on demand, and downloads as PNG, SVG or CSV.

import { useEffect, useMemo, useRef, useState } from 'react';
import { Download, Table2 } from 'lucide-react';
import { drawChart, type Drawn } from '@paperclip/core/chart-option';
import type { Chart, ChartLang } from '@paperclip/core/charts';
import { cellText, tableToCsv, type Table } from '@paperclip/core/data';
import { citationMeta, sourceTitle, type SourceFields } from '@paperclip/core/sources';
import { Button, Spinner, useToast } from '../components/ui.tsx';
import { errorText } from '../server/client.ts';
import { download, loadEcharts, pngOf, svgOf, type EchartsInstance } from './echarts.ts';
import { useChartTheme } from './theme.ts';

const SOURCE_WORD: Record<ChartLang, string> = { en: 'Source', fr: 'Source', de: 'Quelle', es: 'Fuente', it: 'Fonte', nl: 'Bron', pt: 'Fonte' };

/** "Source: …", in the chart's language. */
export const sourceCaption = (chart: Chart, source: string) => (source ? `${SOURCE_WORD[chart.lang]}: ${source}` : '');

/** A source as a chart caption: its title and citation line. */
export const sourceLabel = (s: (Pick<SourceFields, 'title' | 'url' | 'doi' | 'authors' | 'year' | 'publishedIn' | 'publisher' | 'pages'>) | undefined) =>
  (s ? [sourceTitle(s), citationMeta(s)].filter(Boolean).join(', ') : '');

const EXPORT = { width: 960, height: 600 };

const fileName = (chart: Chart) =>
  (chart.title || 'chart').normalize('NFKD').replace(/[̀-ͯ]/g, '').replace(/[^a-z0-9]+/gi, '-').replace(/^-|-$/g, '').toLowerCase().slice(0, 60) || 'chart';

export function ChartFigure({ chart, table, notes = [], caption = '', downloads = true }: {
  chart: Chart; table: Table; notes?: string[]; caption?: string; downloads?: boolean;
}) {
  const theme = useChartTheme();
  const toast = useToast();
  const [showData, setShowData] = useState(false);
  const drawn = useMemo(() => drawChart(chart, table, theme), [chart, table, theme]);
  const allNotes = [...notes, ...(drawn.type === 'problems' ? [] : drawn.notes)];

  async function picture(kind: 'png' | 'svg') {
    try {
      const out = drawChart(chart, table, theme, { titles: true, caption });
      if (out.type !== 'echarts') return;
      const svg = await svgOf({ ...out.option, backgroundColor: theme.surface }, EXPORT.width, EXPORT.height);
      if (kind === 'svg') download(svg, `${fileName(chart)}.svg`, 'image/svg+xml');
      else download(await pngOf(svg, EXPORT.width, EXPORT.height), `${fileName(chart)}.png`);
    } catch (e) {
      toast(errorText(e));
    }
  }

  return (
    <figure className="chart">
      {(chart.title || chart.subtitle) && (
        <div className="chart__head">
          {chart.title && <p className="chart__title">{chart.title}</p>}
          {chart.subtitle && <p className="chart__subtitle">{chart.subtitle}</p>}
        </div>
      )}
      <Drawing drawn={drawn} label={chart.title || 'Chart'} />
      {caption && <figcaption className="chart__caption">{caption}</figcaption>}
      {allNotes.length > 0 && <ul className="chart__notes">{allNotes.map((n, i) => <li key={i}>{n}</li>)}</ul>}
      {downloads && drawn.type !== 'problems' && (
        <div className="chart__actions">
          <Button size="sm" variant="ghost" aria-expanded={showData} onClick={() => setShowData((s) => !s)}><Table2 size={14} /> {showData ? 'Hide the data' : 'See the data'}</Button>
          {drawn.type === 'echarts' && <Button size="sm" variant="ghost" onClick={() => void picture('png')}><Download size={14} /> PNG</Button>}
          {drawn.type === 'echarts' && <Button size="sm" variant="ghost" onClick={() => void picture('svg')}><Download size={14} /> SVG</Button>}
          <Button size="sm" variant="ghost" onClick={() => download(tableToCsv(table), `${fileName(chart)}.csv`, 'text/csv')}><Download size={14} /> CSV</Button>
        </div>
      )}
      {showData && <DataTable table={table} />}
    </figure>
  );
}

function Drawing({ drawn, label }: { drawn: Drawn; label: string }) {
  switch (drawn.type) {
    case 'problems':
      return <div className="chart__problems" role="note"><p>The chart cannot be drawn yet:</p><ul>{drawn.problems.map((p, i) => <li key={i}>{p}</li>)}</ul></div>;
    case 'number':
      return (
        <div className="chart-number">
          <span className="chart-number__value">{drawn.value}</span>
          {drawn.label && <span className="chart-number__label">{drawn.label}</span>}
          {drawn.change && <span className="chart-number__change" data-trend={drawn.trend}>{drawn.change}</span>}
        </div>
      );
    case 'table':
      return (
        <div className="chart-table">
          <table>
            <thead><tr>{drawn.columns.map((c) => <th key={c.name} data-type={c.type}>{c.name}</th>)}</tr></thead>
            <tbody>{drawn.rows.map((r, i) => <tr key={i}>{r.map((v, j) => <td key={j} data-type={drawn.columns[j]?.type}>{v}</td>)}</tr>)}</tbody>
          </table>
        </div>
      );
    case 'echarts':
      return <EchartsBox option={drawn.option} label={label} />;
  }
}

/** ECharts in the page, redrawn when the option changes and resized with its box. */
function EchartsBox({ option, label }: { option: Record<string, unknown>; label: string }) {
  const box = useRef<HTMLDivElement>(null);
  const chart = useRef<EchartsInstance | null>(null);
  const latest = useRef(option);
  const [state, setState] = useState<'loading' | 'ready' | 'failed'>('loading');
  latest.current = option;

  useEffect(() => {
    let alive = true;
    let resize: ResizeObserver | null = null;
    loadEcharts().then(({ echarts }) => {
      if (!alive || !box.current) return;
      const c = echarts.init(box.current, null, { renderer: 'svg' });
      chart.current = c;
      c.setOption(latest.current, true);
      resize = new ResizeObserver(() => c.resize());
      resize.observe(box.current);
      setState('ready');
    }).catch(() => { if (alive) setState('failed'); });
    return () => {
      alive = false;
      resize?.disconnect();
      chart.current?.dispose();
      chart.current = null;
    };
  }, []);

  useEffect(() => { chart.current?.setOption(option, true); }, [option]);

  return (
    <div className="chart__drawing">
      <div ref={box} className="chart__canvas" role="img" aria-label={label} />
      {state === 'loading' && <span className="chart__wait"><Spinner label="Loading the chart" /></span>}
      {state === 'failed' && <p className="chart__wait">The chart could not be loaded. Check the connection and open it again.</p>}
    </div>
  );
}

const SHOWN_ROWS = 500;

/** The table a chart is drawn from, after its steps. */
export function DataTable({ table }: { table: Table }) {
  return (
    <div className="chart-table chart-table--data">
      <table>
        <thead><tr>{table.columns.map((c) => <th key={c.name} data-type={c.type}><span>{c.name}</span><small>{c.type}</small></th>)}</tr></thead>
        <tbody>
          {table.rows.slice(0, SHOWN_ROWS).map((r, i) => (
            <tr key={i}>{r.map((v, j) => <td key={j} data-type={table.columns[j]?.type} className={v == null ? 'is-empty' : undefined}>{cellText(v)}</td>)}</tr>
          ))}
        </tbody>
      </table>
      {table.rows.length > SHOWN_ROWS && <p className="panel__meta">The first {SHOWN_ROWS} of {table.rows.length} rows. Download the CSV for all of them.</p>}
    </div>
  );
}
