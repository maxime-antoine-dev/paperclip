// The small picture of a chart on a capsule card (lot 8): drawn once the card comes into
// view, as a still SVG with no axes or legend, and kept while the chart, its data and
// the theme stay the same.

import { createContext, useContext, useEffect, useMemo, useRef, useState, type ReactNode, type RefObject } from 'react';
import { drawChart } from '@paperclip/core/chart-option';
import type { Chart } from '@paperclip/core/charts';
import { t, tn } from '../lib/i18n.ts';
import type { AnySource } from '../server/library.ts';
import { svgOf } from './echarts.ts';
import { useChartTheme } from './use-chart-theme.ts';
import { isDataSource, useDocumentBytes, usePrepared, type Via } from './dataset.ts';

/** What a card needs to draw its chart: the sources the board can read, and how to fetch them. */
export type ChartSources = { sources: Map<string, AnySource>; via: (sourceId: string) => Via };
export const ChartSourcesContext = createContext<ChartSources | null>(null);
export const useChartSources = () => useContext(ChartSourcesContext);

const SIZE = { width: 232, height: 84 };
const pictures = new Map<string, string>();
const remember = (key: string, svg: string) => {
  pictures.set(key, svg);
  if (pictures.size > 200) pictures.delete(pictures.keys().next().value!);
};

function useSeen(ref: RefObject<HTMLElement | null>): boolean {
  const [seen, setSeen] = useState(false);
  useEffect(() => {
    const el = ref.current;
    if (!el || seen) return;
    if (typeof IntersectionObserver === 'undefined') { setSeen(true); return; }
    const io = new IntersectionObserver((entries) => { if (entries.some((e) => e.isIntersecting)) setSeen(true); }, { rootMargin: '200px' });
    io.observe(el);
    return () => io.disconnect();
  }, [ref, seen]);
  return seen;
}

export function ChartThumb({ chart, sourceId }: { chart: Chart; sourceId: string | undefined }) {
  const ctx = useChartSources();
  const source = sourceId ? ctx?.sources.get(sourceId) : undefined;
  const ref = useRef<HTMLSpanElement>(null);
  const seen = useSeen(ref);
  const theme = useChartTheme();
  const bytes = useDocumentBytes(seen && isDataSource(source) ? source : null, sourceId && ctx ? ctx.via(sourceId) : null);
  const prepared = usePrepared(bytes.data, source?.file, chart.read, chart.steps);
  const drawn = useMemo(() => (prepared?.ok ? drawChart(chart, prepared.table, theme, { still: true }) : null), [prepared, chart, theme]);
  const key = source && drawn?.type === 'echarts' ? `${source.id}:${source.updatedAt}:${JSON.stringify(chart)}:${theme.palette.join()}${theme.text}` : '';
  const [svg, setSvg] = useState<string | null>(() => (key ? pictures.get(key) ?? null : null));

  useEffect(() => {
    if (!key || drawn?.type !== 'echarts') { setSvg(null); return; }
    const known = pictures.get(key);
    if (known) { setSvg(known); return; }
    let alive = true;
    svgOf(drawn.option, SIZE.width, SIZE.height).then((s) => { remember(key, s); if (alive) setSvg(s); }).catch(() => { if (alive) setSvg(null); });
    return () => { alive = false; };
  }, [key, drawn]);

  let body: ReactNode = null;
  if (svg) body = <img src={`data:image/svg+xml;charset=utf-8,${encodeURIComponent(svg)}`} alt="" width={SIZE.width} height={SIZE.height} draggable={false} />;
  else if (drawn?.type === 'number') body = <span className="capsule__chart-number">{drawn.value}</span>;
  else if (drawn?.type === 'table') body = <span className="capsule__chart-text">{tn(drawn.rows.length, 'Table, {n} row', 'Table, {n} rows')}</span>;
  else if (drawn?.type === 'problems' || prepared?.ok === false || (source && !isDataSource(source))) body = <span className="capsule__chart-text">{t('The chart needs a look')}</span>;
  else if (bytes.isError) body = <span className="capsule__chart-text">{t('Chart (its data could not be loaded)')}</span>;
  return <span ref={ref} className="capsule__chart" aria-hidden="true">{body}</span>;
}
