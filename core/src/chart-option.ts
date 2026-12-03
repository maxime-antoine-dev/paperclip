// Drawing a chart (lot 8): a chart and its table (after the steps) into what is shown. Most
// kinds become an ECharts option object, built here without importing ECharts, so the
// browser draws it now and the server can draw the same chart later (exports, published
// pages). Tables and big numbers come back as text for the app to lay out. Colours come in
// as a theme, resolved from the app's tokens; everything written (numbers, dates) follows
// the chart's language, never the machine's. Labels from the data are escaped wherever
// they reach HTML (tooltips).

import { cellText, dateMs, groupDigits, type Cell, type Column, type Table } from './data.ts';
import {
  CHART_LIMITS, chartProblems, colorTargets, dateGrain, formatDate, formatNumber, isYearLike,
  type Chart, type Combine, type DateGrain, type NumberFormat,
} from './charts.ts';

export type ChartTheme = {
  /** chart-1 to chart-8. */
  palette: string[];
  /** The others, when one series is highlighted. */
  muted: string;
  /** Low and high, for heatmaps of values on one side of zero. */
  sequential: [string, string];
  /** Low, zero and high, for heatmaps of values on both sides. */
  diverging: [string, string, string];
  text: string;
  faint: string;
  /** Split lines behind the data. */
  grid: string;
  /** Axis lines and ticks, which must be seen (3:1). */
  axis: string;
  surface: string;
  font: string;
};

export type Drawn =
  | { type: 'echarts'; option: Record<string, unknown>; notes: string[] }
  | { type: 'table'; columns: Column[]; rows: string[][]; notes: string[] }
  | { type: 'number'; value: string; label: string; change: string; trend: -1 | 0 | 1; notes: string[] }
  | { type: 'problems'; problems: string[] };

export type DrawOptions = {
  /** A small still picture: no tooltips, legend, labels or animation. */
  still?: boolean;
  /** Draw the title, subtitle and `caption` inside the picture (for downloads). */
  titles?: boolean;
  caption?: string;
};

/** Rows a table chart shows; the whole table is under "See the data". */
export const TABLE_ROWS = 500;

export const escapeHtml = (s: string) => s.replace(/[&<>"']/g, (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' })[c]!);

/** An ISO date from a time in milliseconds (UTC). */
const isoOfMs = (ms: number) => new Date(ms).toISOString().slice(0, 16).replace(/T00:00$/, '');

function combine(values: number[], how: Combine): number | null {
  if (how === 'count') return values.length;
  if (!values.length) return null;
  const sum = values.reduce((s, v) => s + v, 0);
  return how === 'mean' ? sum / values.length : sum;
}

function niceStep(raw: number): number {
  if (!(raw > 0)) return 1;
  const pow = 10 ** Math.floor(Math.log10(raw));
  const f = raw / pow;
  return (f <= 1 ? 1 : f <= 2 ? 2 : f <= 2.5 ? 2.5 : f <= 5 ? 5 : 10) * pow;
}

/** Draws a chart from its table (after the steps). */
export function drawChart(chart: Chart, table: Table, theme: ChartTheme, opts: DrawOptions = {}): Drawn {
  const problems = chartProblems(chart, table);
  if (problems.length) return { type: 'problems', problems };
  if (!table.rows.length) return { type: 'problems', problems: ['There are no rows to draw: check the filters and steps.'] };
  const d = new Drawer(chart, table, theme, opts);
  switch (chart.kind) {
    case 'line': case 'area': case 'bar': return d.cartesian();
    case 'scatter': return d.scatter();
    case 'pie': return d.pie();
    case 'histogram': return d.histogram();
    case 'heatmap': return d.heatmap();
    case 'table': return d.table();
    case 'number': return d.number();
    // Lot 35.
    case 'timeline': return d.timeline();
    case 'treemap': return d.treemap();
    case 'radar': return d.radar();
    case 'boxplot': return d.boxplot();
    case 'sankey': return d.sankey();
    case 'waterfall': return d.waterfall();
  }
}

/** Items a chronology draws, and nodes and links flows draw: past them it is unreadable. */
const TIMELINE_ITEMS = 400;
const FLOW_NODES = 60;
const FLOW_LINKS = 300;
/** "Total", at the end of a waterfall, in the chart's language. */
const TOTAL: Record<string, string> = { en: 'Total', fr: 'Total', de: 'Gesamt', es: 'Total', it: 'Totale', nl: 'Totaal', pt: 'Total' };

/** The value at quantile `p` of sorted numbers, between the two nearest (the usual "type 7"). */
export function quantile(sorted: readonly number[], p: number): number {
  if (!sorted.length) return NaN;
  const at = (sorted.length - 1) * p;
  const lo = Math.floor(at);
  const hi = Math.ceil(at);
  return sorted[lo] + (sorted[hi] - sorted[lo]) * (at - lo);
}

/** A loop among the flows (a → b → … → a), named, or null: flows must go one way. */
export function flowLoop(links: readonly { source: string; target: string }[]): string[] | null {
  const next = new Map<string, string[]>();
  for (const l of links) next.set(l.source, [...(next.get(l.source) ?? []), l.target]);
  const state = new Map<string, 1 | 2>();
  const path: string[] = [];
  const visit = (n: string): string[] | null => {
    state.set(n, 1);
    path.push(n);
    for (const m of next.get(n) ?? []) {
      if (state.get(m) === 1) return [...path.slice(path.indexOf(m)), m];
      if (!state.has(m)) { const found = visit(m); if (found) return found; }
    }
    path.pop();
    state.set(n, 2);
    return null;
  };
  for (const n of [...next.keys()].sort()) if (!state.has(n)) { const found = visit(n); if (found) return found; }
  return null;
}

class Drawer {
  readonly notes: string[] = [];
  private readonly targets: { names: string[]; shared: boolean };
  private readonly chart: Chart;
  private readonly t: Table;
  private readonly theme: ChartTheme;
  private readonly opts: DrawOptions;

  constructor(chart: Chart, t: Table, theme: ChartTheme, opts: DrawOptions) {
    this.chart = chart;
    this.t = t;
    // ECharts writes the font into an SVG attribute without escaping it: double quotes
    // ("Segoe UI") would end the attribute and break the file as a picture.
    this.theme = { ...theme, font: theme.font.replace(/"/g, "'") };
    this.opts = opts;
    this.targets = colorTargets(chart, t);
  }

  private idx(name: string): number {
    return name ? this.t.columns.findIndex((c) => c.name === name) : -1;
  }

  // ---- Writing values ----

  private value(n: number): string {
    return formatNumber(n, this.chart.number, this.chart.lang);
  }

  private count(n: number): string {
    return formatNumber(n, { style: 'plain', decimals: null, unit: '', currency: '' }, this.chart.lang);
  }

  /** How the values of a chart are written: counts plainly, others in the chart's format. */
  private measure(n: number): string {
    return this.chart.combine === 'count' && this.chart.kind !== 'scatter' ? this.count(n) : this.value(n);
  }

  /** A cell of column `c` as a label: dates by language, years without separators. */
  private labeler(c: Column, cells: readonly Cell[]): (v: Cell) => string {
    if (c.type === 'date') {
      const grain: DateGrain = dateGrain(cells.filter((x): x is string => typeof x === 'string'));
      return (v) => (typeof v === 'string' ? formatDate(v, grain, this.chart.lang) : '');
    }
    if (c.type === 'number') {
      const year = isYearLike(cells.filter((x): x is number => typeof x === 'number'));
      const plain: NumberFormat = { style: 'plain', decimals: null, unit: '', currency: '' };
      return (v) => (typeof v === 'number' ? formatNumber(v, plain, this.chart.lang, { year }) : cellText(v));
    }
    return (v) => cellText(v);
  }

  private resolve(c: string): string {
    const m = /^chart-([1-8])$/.exec(c);
    return m ? this.theme.palette[Number(m[1]) - 1] : c;
  }

  /** The colour of a series or category: set by hand, else from the palette; grey when another is highlighted. */
  private color(name: string, i: number): string {
    if (this.chart.highlight && name !== this.chart.highlight && this.targets.names.includes(this.chart.highlight)) return this.theme.muted;
    const set = this.chart.colors[name];
    if (set) return this.resolve(set);
    // The place in colorTargets, as the colour swatches of the graph maker show it.
    const at = this.targets.names.indexOf(name);
    return this.theme.palette[(this.targets.shared ? 0 : at >= 0 ? at : i) % this.theme.palette.length];
  }

  // ---- Common pieces ----

  private base(): Record<string, unknown> {
    const { theme } = this;
    return {
      animation: !this.opts.still,
      backgroundColor: 'transparent',
      textStyle: { fontFamily: theme.font, color: theme.text },
      aria: { enabled: true },
      // Dates are UTC midnights (core/src/data.ts): read in the browser's zone, 2016-01-01
      // would sit in 2015 west of Greenwich and its ticks would shift east of it.
      useUTC: true,
    };
  }

  private legend(n: number): Record<string, unknown> {
    const place = this.chart.legend;
    if (this.opts.still || n < 2 || place === 'none') return { show: false };
    const style = { textStyle: { color: this.theme.text }, icon: 'roundRect', itemWidth: 12, itemHeight: 12, type: 'scroll' };
    if (place === 'right') return { ...style, orient: 'vertical', right: 0, top: 'middle' };
    return place === 'bottom' ? { ...style, bottom: 0, left: 0 } : { ...style, top: this.opts.titles ? 52 : 0, left: 0 };
  }

  private grid(n: number, extra: { bottom?: number } = {}): Record<string, unknown> {
    if (this.opts.still) return { left: 2, right: 2, top: 4, bottom: 2, containLabel: false };
    const legend = n >= 2 && this.chart.legend !== 'none' ? this.chart.legend : null;
    const titles = this.opts.titles ? 52 : 0;
    return {
      left: 8, right: legend === 'right' ? 140 : 24,
      top: titles + (legend === 'top' ? 40 : 28),
      bottom: (extra.bottom ?? 8) + (legend === 'bottom' ? 32 : 0) + (this.opts.titles && this.opts.caption ? 24 : 0),
      containLabel: true,
    };
  }

  private titles(): Record<string, unknown> {
    if (!this.opts.titles || this.opts.still) return {};
    const { theme, chart } = this;
    const list: Record<string, unknown>[] = [];
    if (chart.title || chart.subtitle) {
      list.push({ text: chart.title, subtext: chart.subtitle, left: 0, top: 0, textStyle: { color: theme.text, fontSize: 16, fontWeight: 600 }, subtextStyle: { color: theme.faint, fontSize: 12 } });
    }
    if (this.opts.caption) list.push({ text: this.opts.caption, left: 0, bottom: 0, textStyle: { color: theme.faint, fontSize: 11, fontWeight: 'normal' } });
    return list.length ? { title: list } : {};
  }

  private tooltip(trigger: 'axis' | 'item', formatter: (p: any) => string): Record<string, unknown> {
    if (this.opts.still) return { show: false };
    const { theme } = this;
    return {
      show: true, trigger, confine: true, formatter,
      backgroundColor: theme.surface, borderColor: theme.grid, textStyle: { color: theme.text, fontFamily: theme.font, fontSize: 12 },
      axisPointer: { type: trigger === 'axis' ? 'line' : 'none', lineStyle: { color: theme.faint } },
    };
  }

  private axisStyle(name: string, show = true): Record<string, unknown> {
    const { theme } = this;
    if (this.opts.still) return { show: false };
    return {
      show,
      name,
      nameLocation: 'end',
      nameTextStyle: { color: theme.faint, align: 'left', padding: [0, 0, 4, 0] },
      axisLine: { lineStyle: { color: theme.axis } },
      axisTick: { lineStyle: { color: theme.axis } },
      axisLabel: { color: theme.faint, hideOverlap: true },
      splitLine: { lineStyle: { color: theme.grid } },
    };
  }

  // ---- Line, area, bars ----

  cartesian(): Drawn {
    const { chart, t, theme } = this;
    const isBar = chart.kind === 'bar';
    const xi = this.idx(chart.x);
    const xCol = t.columns[xi];
    const yis = chart.y.map((y) => this.idx(y)).filter((i) => i >= 0);
    const si = this.idx(chart.series);
    const axisType: 'time' | 'value' | 'category' = isBar ? 'category' : xCol.type === 'date' ? 'time' : xCol.type === 'number' ? 'value' : 'category';

    // Values per series and x, in the order they come.
    const xs = new Map<string, Cell>();
    const groups = new Map<string, Map<string, number[]>>();
    const add = (series: string, key: string, v: Cell) => {
      if (v == null || (typeof v !== 'number' && chart.combine !== 'count')) return;
      let g = groups.get(series);
      if (!g) { g = new Map(); groups.set(series, g); }
      const list = g.get(key);
      const n = typeof v === 'number' ? v : 1;
      if (list) list.push(n); else g.set(key, [n]);
    };
    for (const r of t.rows) {
      const x = r[xi];
      if (x == null) continue;
      const key = cellText(x);
      if (!xs.has(key)) xs.set(key, x);
      if (si >= 0) {
        if (r[si] != null) add(cellText(r[si]), key, r[yis[0]]);
      } else {
        for (const yi of yis) add(t.columns[yi].name, key, r[yi]);
      }
    }
    let names = [...groups.keys()];
    const totals = new Map(names.map((n) => [n, [...groups.get(n)!.values()].reduce((s, v) => s + (combine(v, chart.combine) ?? 0), 0)]));
    if (names.length > CHART_LIMITS.series) {
      this.notes.push(`Only the ${CHART_LIMITS.series} largest of ${names.length} series are drawn.`);
      names = names.slice().sort((a, b) => totals.get(b)! - totals.get(a)! || (a < b ? -1 : 1)).slice(0, CHART_LIMITS.series);
      names.sort((a, b) => [...groups.keys()].indexOf(a) - [...groups.keys()].indexOf(b));
    }

    let keys = [...xs.keys()];
    const xOf = (k: string): number => (xCol.type === 'date' ? dateMs(xs.get(k) as string) : (xs.get(k) as number));
    if (xCol.type === 'date' || xCol.type === 'number') keys.sort((a, b) => xOf(a) - xOf(b));
    const value = (name: string, k: string) => {
      const v = groups.get(name)?.get(k);
      return v ? combine(v, chart.combine) : null;
    };
    if (isBar && chart.sort !== 'data') {
      const sum = (k: string) => names.reduce((s, n) => s + (value(n, k) ?? 0), 0);
      keys.sort((a, b) => (chart.sort === 'asc' ? sum(a) - sum(b) : sum(b) - sum(a)) || (a < b ? -1 : 1));
    }
    if (axisType === 'category' && keys.length > CHART_LIMITS.categories) {
      this.notes.push(`Only the first ${CHART_LIMITS.categories} of ${keys.length} ${isBar ? 'bars' : 'points'} are drawn: filter or group the rows.`);
      keys = keys.slice(0, CHART_LIMITS.categories);
    }
    const points = keys.length * Math.max(1, names.length);
    if (!isBar && points > CHART_LIMITS.points) {
      const stride = Math.ceil(points / CHART_LIMITS.points);
      const total = keys.length;
      keys = keys.filter((_, i) => i % stride === 0 || i === total - 1);
      this.notes.push(`${groupDigits(total * names.length)} points are too many to draw: one in ${stride} is shown.`);
    }

    // A log scale cannot show zero or less. Bars start at zero, so they never take one.
    const log = chart.log && !isBar;
    let dropped = 0;
    const shown = (v: number | null) => {
      if (v == null) return null;
      if (log && v <= 0) { dropped += 1; return null; }
      return v;
    };
    const label = this.labeler(xCol, [...xs.values()]);
    const many = names.length;
    const series = names.map((name, i) => {
      const color = this.color(name, i);
      const data = axisType === 'category'
        ? keys.map((k) => {
          const v = shown(value(name, k));
          // Bars of one series can each take their own colour (or be greyed by a highlight).
          return isBar && many === 1 && this.targets.shared ? { value: v, itemStyle: { color: this.color(k, 0) } } : v;
        })
        : keys.map((k) => [xOf(k), shown(value(name, k))]);
      const s: Record<string, unknown> = {
        type: isBar ? 'bar' : 'line', name, data,
        itemStyle: { color },
        emphasis: { focus: 'series' },
      };
      if (chart.stack) s.stack = 'total';
      if (isBar) Object.assign(s, { barMaxWidth: 56 });
      else {
        Object.assign(s, {
          lineStyle: { color, width: this.opts.still ? 1.5 : 2 }, showSymbol: !this.opts.still && keys.length <= 60, symbolSize: 5, connectNulls: false,
          ...(chart.kind === 'area' ? { areaStyle: { color, opacity: chart.stack ? 0.85 : 0.25 } } : {}),
        });
      }
      return s;
    });
    if (dropped) this.notes.push(`${dropped} value${dropped > 1 ? 's' : ''} at zero or below cannot go on a log scale, and ${dropped > 1 ? 'are' : 'is'} left out.`);

    const grain: DateGrain = xCol.type === 'date' ? dateGrain([...xs.values()].filter((x): x is string => typeof x === 'string')) : 'day';
    const xYear = xCol.type === 'number' && isYearLike([...xs.values()].filter((x): x is number => typeof x === 'number'));
    const plain: NumberFormat = { style: 'plain', decimals: null, unit: '', currency: '' };
    const writeX = (v: number) => (axisType === 'time' ? formatDate(isoOfMs(v), grain, chart.lang) : formatNumber(v, plain, chart.lang, { year: xYear }));
    const zoom = !this.opts.still && axisType !== 'category' && keys.length > 30;

    const valueAxis: Record<string, unknown> = {
      ...this.axisStyle(chart.yTitle),
      type: log ? 'log' : 'value',
      // Bars start at zero; lines may start where their values do.
      scale: !isBar && !log,
      ...(chart.yMin != null ? { min: isBar ? Math.min(chart.yMin, 0) : chart.yMin } : {}),
      ...(chart.yMax != null ? { max: chart.yMax } : {}),
    };
    if (!this.opts.still) (valueAxis.axisLabel as Record<string, unknown>).formatter = (v: number) => this.measure(v);
    const xAxis: Record<string, unknown> = { ...this.axisStyle(chart.xTitle), type: axisType, splitLine: { show: false } };
    // Whole numbers (years, counts) get whole ticks: no "2019.5".
    if (axisType === 'value' && [...xs.values()].every((x) => typeof x !== 'number' || Number.isInteger(x))) xAxis.minInterval = 1;
    if (axisType === 'category') {
      xAxis.data = keys.map((k) => label(xs.get(k) ?? null));
      if (!this.opts.still) xAxis.axisTick = { alignWithLabel: true, lineStyle: { color: theme.axis } };
    } else {
      // The axis spans the data, also in a still picture (else years start from 0).
      xAxis.min = 'dataMin';
      xAxis.max = 'dataMax';
      if (!this.opts.still) (xAxis.axisLabel as Record<string, unknown>).formatter = writeX;
    }
    const horizontal = isBar && chart.horizontal;
    if (horizontal) {
      xAxis.inverse = true;
      xAxis.nameLocation = 'start';
      valueAxis.nameLocation = 'end';
    }

    const head = (p: any): string => {
      if (axisType === 'category') return escapeHtml(String(p.name ?? ''));
      return escapeHtml(writeX(Array.isArray(p.value) ? p.value[0] : p.axisValue));
    };
    const option: Record<string, unknown> = {
      ...this.base(),
      ...this.titles(),
      legend: this.legend(names.length),
      grid: this.grid(names.length, { bottom: zoom ? 48 : 8 }),
      tooltip: this.tooltip('axis', (params: any) => {
        const list = (Array.isArray(params) ? params : [params]).filter((p: any) => {
          const v = Array.isArray(p.value) ? p.value[1] : p.value?.value ?? p.value;
          return v != null;
        });
        if (!list.length) return '';
        const rows = list.map((p: any) => {
          const v = Array.isArray(p.value) ? p.value[1] : typeof p.value === 'object' && p.value ? p.value.value : p.value;
          return `${p.marker}${escapeHtml(String(p.seriesName))}&nbsp;&nbsp;<b>${escapeHtml(this.measure(v))}</b>`;
        });
        return `${head(list[0])}<br/>${rows.join('<br/>')}`;
      }),
      xAxis: horizontal ? valueAxis : xAxis,
      yAxis: horizontal ? xAxis : valueAxis,
      series,
    };
    if (zoom) {
      option.dataZoom = [
        { type: 'inside', xAxisIndex: 0, filterMode: 'none' },
        { type: 'slider', xAxisIndex: 0, height: 18, bottom: 8 + (chart.legend === 'bottom' ? 32 : 0), filterMode: 'none', borderColor: theme.grid, textStyle: { color: theme.faint }, labelFormatter: (v: number) => writeX(v) },
      ];
    }
    return { type: 'echarts', option, notes: this.notes };
  }

  // ---- Scatter ----

  scatter(): Drawn {
    const { chart, t } = this;
    const xi = this.idx(chart.x);
    const yi = this.idx(chart.y[0]);
    const si = this.idx(chart.series);
    const zi = this.idx(chart.size);
    const li = this.idx(chart.label);
    const extras = chart.extra.map((e) => this.idx(e)).filter((i) => i >= 0);
    const bySeries = new Map<string, Record<string, unknown>[]>();
    let maxSize = 0;
    let total = 0;
    const rows = t.rows.filter((r) => typeof r[xi] === 'number' && typeof r[yi] === 'number');
    const stride = Math.max(1, Math.ceil(rows.length / CHART_LIMITS.points));
    if (stride > 1) this.notes.push(`${groupDigits(rows.length)} points are too many to draw: one in ${stride} is shown.`);
    const label = li >= 0 ? this.labeler(t.columns[li], t.rows.map((r) => r[li])) : null;
    const extraLabels = extras.map((i) => this.labeler(t.columns[i], t.rows.map((r) => r[i])));
    rows.forEach((r, k) => {
      if (k % stride) return;
      const name = si >= 0 ? cellText(r[si]) || '—' : chart.y[0];
      const size = zi >= 0 && typeof r[zi] === 'number' ? Math.max(0, r[zi] as number) : 0;
      maxSize = Math.max(maxSize, size);
      total += 1;
      const item = {
        value: [r[xi], r[yi], size],
        name: label ? label(r[li]) : '',
        extra: extras.map((i, j) => `${t.columns[i].name}: ${extraLabels[j](r[i])}`),
      };
      const list = bySeries.get(name);
      if (list) list.push(item); else bySeries.set(name, [item]);
    });
    if (!total) return { type: 'problems', problems: ['No row has a number on both axes.'] };
    const names = [...bySeries.keys()].slice(0, CHART_LIMITS.series);
    if (bySeries.size > names.length) this.notes.push(`Only the first ${CHART_LIMITS.series} colours are drawn; the other points are left out.`);
    const plain: NumberFormat = { style: 'plain', decimals: null, unit: '', currency: '' };
    const xName = chart.xTitle || chart.x;
    const yName = chart.yTitle || chart.y[0];
    const symbolSize = zi >= 0 && maxSize > 0
      ? (v: number[]) => (this.opts.still ? 2 : 4) + (this.opts.still ? 10 : 36) * Math.sqrt(v[2] / maxSize)
      : this.opts.still ? 3 : 8;
    const series = names.map((name, i) => {
      const color = this.color(name, i);
      return { type: 'scatter', name, data: bySeries.get(name), symbolSize, itemStyle: { color, opacity: 0.8 }, emphasis: { focus: 'series' } };
    });
    const valueAxis = (title: string) => {
      const a: Record<string, unknown> = { ...this.axisStyle(title), type: chart.log ? 'log' : 'value', scale: true };
      if (!this.opts.still) (a.axisLabel as Record<string, unknown>).formatter = (v: number) => formatNumber(v, plain, chart.lang);
      return a;
    };
    const yAxis = valueAxis(chart.yTitle);
    if (chart.yMin != null) yAxis.min = chart.yMin;
    if (chart.yMax != null) yAxis.max = chart.yMax;
    return {
      type: 'echarts', notes: this.notes, option: {
        ...this.base(), ...this.titles(),
        legend: this.legend(names.length),
        grid: this.grid(names.length),
        tooltip: this.tooltip('item', (p: any) => {
          const d = p.data as { value: number[]; name: string; extra: string[] };
          const lines = [
            d.name ? `<b>${escapeHtml(d.name)}</b>` : '',
            names.length > 1 ? `${p.marker}${escapeHtml(String(p.seriesName))}` : '',
            `${escapeHtml(xName)}: ${escapeHtml(formatNumber(d.value[0], plain, chart.lang))}`,
            `${escapeHtml(yName)}: ${escapeHtml(this.value(d.value[1]))}`,
            zi >= 0 ? `${escapeHtml(chart.size)}: ${escapeHtml(formatNumber(d.value[2], plain, chart.lang))}` : '',
            ...d.extra.map(escapeHtml),
          ];
          return lines.filter(Boolean).join('<br/>');
        }),
        xAxis: { ...valueAxis(chart.xTitle), splitLine: { show: false } },
        yAxis,
        series,
      },
    };
  }

  // ---- Pie ----

  pie(): Drawn {
    const { chart, t, theme } = this;
    const xi = this.idx(chart.x);
    const yi = this.idx(chart.y[0]);
    const label = this.labeler(t.columns[xi], t.rows.map((r) => r[xi]));
    // Keyed by the raw value (as colours are), shown by its label.
    const parts = new Map<string, { name: string; v: number[] }>();
    for (const r of t.rows) {
      if (r[xi] == null) continue;
      const v = r[yi];
      if (v == null || (typeof v !== 'number' && chart.combine !== 'count')) continue;
      const k = cellText(r[xi]);
      const n = typeof v === 'number' ? v : 1;
      const part = parts.get(k);
      if (part) part.v.push(n); else parts.set(k, { name: label(r[xi]), v: [n] });
    }
    let data = [...parts.entries()].map(([key, p]) => ({ key, name: p.name, value: combine(p.v, chart.combine) ?? 0 }));
    const negative = data.filter((d) => d.value < 0).length;
    if (negative) this.notes.push(`${negative} part${negative > 1 ? 's are' : ' is'} below zero and cannot be a slice.`);
    data = data.filter((d) => d.value > 0);
    if (chart.sort !== 'data') data.sort((a, b) => (chart.sort === 'asc' ? a.value - b.value : b.value - a.value) || (a.name < b.name ? -1 : 1));
    if (data.length > CHART_LIMITS.categories) {
      this.notes.push(`Only ${CHART_LIMITS.categories} of ${data.length} slices are drawn.`);
      data = data.slice(0, CHART_LIMITS.categories);
    }
    if (data.length > 6) this.notes.push(`This pie has ${data.length} slices: past six, bars are easier to read.`);
    const total = data.reduce((s, d) => s + d.value, 0);
    const pct = (v: number) => formatNumber(total ? (v / total) * 100 : 0, { style: 'percent', decimals: 0, unit: '', currency: '' }, chart.lang);
    const items = data.map((d, i) => ({ name: d.name, value: d.value, itemStyle: { color: this.color(d.key, i), borderColor: theme.surface, borderWidth: 1 } }));
    return {
      type: 'echarts', notes: this.notes, option: {
        ...this.base(), ...this.titles(),
        legend: this.legend(this.opts.still ? 0 : chart.legend === 'none' ? 0 : items.length),
        tooltip: this.tooltip('item', (p: any) => `${p.marker}${escapeHtml(String(p.name))}: <b>${escapeHtml(this.measure(p.value))}</b> (${escapeHtml(pct(p.value))})`),
        series: [{
          type: 'pie', data: items,
          radius: chart.donut ? ['42%', '68%'] : '68%',
          center: ['50%', this.opts.titles ? '58%' : '54%'],
          label: this.opts.still ? { show: false } : { show: true, color: theme.text, formatter: (p: any) => `${p.name}\n${pct(p.value)}` },
          labelLine: { lineStyle: { color: theme.faint } },
        }],
      },
    };
  }

  // ---- Histogram ----

  histogram(): Drawn {
    const { chart, t } = this;
    const yi = this.idx(chart.y[0]);
    const values = t.rows.map((r) => r[yi]).filter((v): v is number => typeof v === 'number');
    if (!values.length) return { type: 'problems', problems: [`“${chart.y[0]}” has no numbers.`] };
    let min = values[0];
    let max = values[0];
    for (const v of values) { if (v < min) min = v; if (v > max) max = v; }
    const bins = chart.bins || Math.max(5, Math.min(40, Math.ceil(Math.log2(values.length) + 1)));
    const step = min === max ? 1 : niceStep((max - min) / bins);
    const start = Math.floor(min / step) * step;
    const n = Math.max(1, Math.floor((max - start) / step) + 1);
    const counts = new Array<number>(n).fill(0);
    for (const v of values) counts[Math.min(n - 1, Math.floor((v - start) / step))] += 1;
    const edge = (k: number) => Number((start + k * step).toPrecision(12));
    const labels = counts.map((_, k) => `${this.value(edge(k))} – ${this.value(edge(k + 1))}`);
    const color = this.color(chart.y[0], 0);
    const valueAxis: Record<string, unknown> = { ...this.axisStyle(chart.yTitle || 'Count'), type: 'value' };
    if (!this.opts.still) (valueAxis.axisLabel as Record<string, unknown>).formatter = (v: number) => this.count(v);
    return {
      type: 'echarts', notes: this.notes, option: {
        ...this.base(), ...this.titles(),
        legend: { show: false },
        grid: this.grid(1),
        tooltip: this.tooltip('axis', (params: any) => {
          const p = Array.isArray(params) ? params[0] : params;
          return `${escapeHtml(String(p.name))}<br/><b>${escapeHtml(this.count(p.value))}</b>`;
        }),
        xAxis: { ...this.axisStyle(chart.xTitle || chart.y[0]), type: 'category', data: labels, splitLine: { show: false } },
        yAxis: valueAxis,
        series: [{ type: 'bar', data: counts, barCategoryGap: '4%', itemStyle: { color } }],
      },
    };
  }

  // ---- Heatmap ----

  heatmap(): Drawn {
    const { chart, t, theme } = this;
    const xi = this.idx(chart.x);
    const ri = this.idx(chart.series);
    const vi = this.idx(chart.y[0]);
    const raws = new Map<string, Cell>();
    const order = (i: number): string[] => {
      const c = t.columns[i];
      const seen = new Map<string, Cell>();
      for (const r of t.rows) if (r[i] != null && !seen.has(cellText(r[i]))) seen.set(cellText(r[i]), r[i]);
      const keys = [...seen.keys()];
      if (c.type === 'number') keys.sort((a, b) => (seen.get(a) as number) - (seen.get(b) as number));
      if (c.type === 'date') keys.sort();
      for (const [k, v] of seen) raws.set(`${i}:${k}`, v);
      return keys.slice(0, CHART_LIMITS.categories);
    };
    const cols = order(xi);
    const rows = order(ri);
    if (cols.length === CHART_LIMITS.categories || rows.length === CHART_LIMITS.categories) this.notes.push(`At most ${CHART_LIMITS.categories} columns and rows are drawn.`);
    const ci = new Map(cols.map((k, i) => [k, i]));
    const rix = new Map(rows.map((k, i) => [k, i]));
    const cells = new Map<string, number[]>();
    for (const r of t.rows) {
      const a = ci.get(cellText(r[xi]));
      const b = rix.get(cellText(r[ri]));
      const v = r[vi];
      if (a === undefined || b === undefined || v == null || (typeof v !== 'number' && chart.combine !== 'count')) continue;
      const key = `${a},${b}`;
      const n = typeof v === 'number' ? v : 1;
      const list = cells.get(key);
      if (list) list.push(n); else cells.set(key, [n]);
    }
    const data = [...cells.entries()].map(([k, v]) => [...k.split(',').map(Number), combine(v, chart.combine) ?? 0]);
    if (!data.length) return { type: 'problems', problems: ['No row has both a column, a row and a value.'] };
    let lo = data[0][2];
    let hi = data[0][2];
    for (const d of data) { if (d[2] < lo) lo = d[2]; if (d[2] > hi) hi = d[2]; }
    const both = lo < 0 && hi > 0;
    if (both) { const m = Math.max(-lo, hi); lo = -m; hi = m; }
    if (lo === hi) hi = lo + 1;
    const xLabel = this.labeler(t.columns[xi], t.rows.map((r) => r[xi]));
    const rLabel = this.labeler(t.columns[ri], t.rows.map((r) => r[ri]));
    const colLabels = cols.map((k) => xLabel(raws.get(`${xi}:${k}`) ?? null));
    const rowLabels = rows.map((k) => rLabel(raws.get(`${ri}:${k}`) ?? null));
    const showLabels = !this.opts.still && data.length <= 80;
    return {
      type: 'echarts', notes: this.notes, option: {
        ...this.base(), ...this.titles(),
        grid: this.grid(1, { bottom: this.opts.still ? 2 : 48 }),
        tooltip: this.tooltip('item', (p: any) => `${escapeHtml(rowLabels[p.value[1]])} · ${escapeHtml(colLabels[p.value[0]])}<br/><b>${escapeHtml(this.measure(p.value[2]))}</b>`),
        xAxis: { ...this.axisStyle(chart.xTitle), type: 'category', data: colLabels, splitArea: { show: false }, splitLine: { show: false } },
        yAxis: { ...this.axisStyle(chart.yTitle), type: 'category', data: rowLabels, splitLine: { show: false } },
        visualMap: {
          show: !this.opts.still, min: lo, max: hi, calculable: false, orient: 'horizontal', left: 'center', bottom: 0, itemHeight: 120,
          inRange: { color: both ? theme.diverging : theme.sequential }, textStyle: { color: theme.faint },
          formatter: (v: number) => this.measure(v),
        },
        series: [{
          type: 'heatmap', data,
          label: { show: showLabels, color: theme.text, textBorderColor: theme.surface, textBorderWidth: 2, formatter: (p: any) => this.measure(p.value[2]) },
          itemStyle: { borderColor: theme.surface, borderWidth: 1 },
        }],
      },
    };
  }

  // ---- Table and big number ----

  table(): Drawn {
    const { t } = this;
    const labels = t.columns.map((c, i) => this.labeler(c, t.rows.map((r) => r[i])));
    if (t.rows.length > TABLE_ROWS) this.notes.push(`Only the first ${TABLE_ROWS} of ${groupDigits(t.rows.length)} rows are shown: filter or group them.`);
    const rows = t.rows.slice(0, TABLE_ROWS).map((r) => r.map((c, i) => (t.columns[i].type === 'number' && typeof c === 'number' && !isYearLike([c]) ? this.value(c) : labels[i](c))));
    return { type: 'table', columns: t.columns, rows, notes: this.notes };
  }

  number(): Drawn {
    const { chart, t } = this;
    const yi = this.idx(chart.y[0]);
    const xi = this.idx(chart.x);
    if (xi < 0) {
      const values = t.rows.map((r) => r[yi]).filter((v): v is number => typeof v === 'number');
      const v = combine(values, chart.combine);
      if (v == null) return { type: 'problems', problems: [`“${chart.y[0]}” has no numbers.`] };
      return { type: 'number', value: this.measure(v), label: chart.yTitle || chart.y[0], change: '', trend: 0, notes: this.notes };
    }
    const xCol = t.columns[xi];
    const by = new Map<string, { x: Cell; v: number[] }>();
    for (const r of t.rows) {
      if (r[xi] == null || typeof r[yi] !== 'number') continue;
      const k = cellText(r[xi]);
      const g = by.get(k);
      if (g) g.v.push(r[yi] as number); else by.set(k, { x: r[xi], v: [r[yi] as number] });
    }
    const groups = [...by.values()].sort((a, b) => (xCol.type === 'date' ? (cellText(a.x) < cellText(b.x) ? -1 : 1) : (a.x as number) - (b.x as number)));
    if (!groups.length) return { type: 'problems', problems: [`“${chart.y[0]}” has no numbers.`] };
    const label = this.labeler(xCol, groups.map((g) => g.x));
    const last = groups[groups.length - 1];
    const lastV = combine(last.v, chart.combine) ?? 0;
    const prev = groups.length > 1 ? groups[groups.length - 2] : null;
    let change = '';
    let trend: -1 | 0 | 1 = 0;
    if (prev) {
      const p = combine(prev.v, chart.combine) ?? 0;
      const diff = lastV - p;
      trend = diff > 0 ? 1 : diff < 0 ? -1 : 0;
      const sign = diff > 0 ? '+' : '';
      const pct = p !== 0 ? ` (${sign}${formatNumber((diff / Math.abs(p)) * 100, { style: 'percent', decimals: 1, unit: '', currency: '' }, chart.lang)})` : '';
      change = `${sign}${this.measure(diff)}${pct} since ${label(prev.x)}`;
    }
    return { type: 'number', value: this.measure(lastV), label: `${chart.yTitle || chart.y[0]}, ${label(last.x)}`, change, trend, notes: this.notes };
  }

  // ---- Lot 35: chronology, treemap, radar, box plot, flows, waterfall ----

  /** A time axis (dates) or a number axis (years, ages): values in ms or as they are, and how to write them. */
  private timeAxis(c: Column, cells: readonly Cell[]): { at: (v: Cell) => number | null; write: (n: number) => string; type: 'time' | 'value' } {
    const plain: NumberFormat = { style: 'plain', decimals: null, unit: '', currency: '' };
    if (c.type === 'date') {
      const grain = dateGrain(cells.filter((x): x is string => typeof x === 'string'));
      return { at: (v) => (typeof v === 'string' ? dateMs(v) : null), write: (n) => formatDate(isoOfMs(n), grain, this.chart.lang), type: 'time' };
    }
    const year = isYearLike(cells.filter((x): x is number => typeof x === 'number'));
    return { at: (v) => (typeof v === 'number' ? v : null), write: (n) => formatNumber(n, plain, this.chart.lang, { year }), type: 'value' };
  }

  timeline(): Drawn {
    const { chart, t, theme } = this;
    const xi = this.idx(chart.x);
    const ei = this.idx(chart.end);
    const li = this.idx(chart.label);
    const si = this.idx(chart.series);
    const axis = this.timeAxis(t.columns[xi], [...t.rows.map((r) => r[xi]), ...(ei >= 0 ? t.rows.map((r) => r[ei]) : [])]);
    const name = this.labeler(t.columns[li], t.rows.map((r) => r[li]));
    const extras = chart.extra.map((e) => this.idx(e)).filter((i) => i >= 0);
    const extraLabels = extras.map((i) => this.labeler(t.columns[i], t.rows.map((r) => r[i])));
    const lanes: string[] = [];
    let backwards = 0;
    let items: { lane: number; start: number; end: number | null; name: string; extra: string[] }[] = [];
    for (const r of t.rows) {
      const start = axis.at(r[xi]);
      if (start == null) continue;
      let end = ei >= 0 ? axis.at(r[ei]) : null;
      if (end != null && end < start) { backwards += 1; end = null; }
      const lane = si >= 0 ? cellText(r[si]) || '—' : '';
      if (!lanes.includes(lane)) lanes.push(lane);
      items.push({ lane: lanes.indexOf(lane), start, end, name: name(r[li]), extra: extras.map((i, j) => `${t.columns[i].name}: ${extraLabels[j](r[i])}`) });
    }
    if (!items.length) return { type: 'problems', problems: [`No row has a ${axis.type === 'time' ? 'date' : 'number'} in “${chart.x}”.`] };
    if (backwards) this.notes.push(`${backwards} period${backwards > 1 ? 's end' : ' ends'} before ${backwards > 1 ? 'they start' : 'it starts'}: drawn as ${backwards > 1 ? 'events' : 'an event'} at the start.`);
    if (lanes.length > CHART_LIMITS.series) {
      this.notes.push(`Only the first ${CHART_LIMITS.series} of ${lanes.length} lanes are drawn.`);
      items = items.filter((i) => i.lane < CHART_LIMITS.series);
      lanes.length = CHART_LIMITS.series;
    }
    items.sort((a, b) => a.start - b.start || a.lane - b.lane);
    if (items.length > TIMELINE_ITEMS) {
      this.notes.push(`Only the first ${TIMELINE_ITEMS} of ${groupDigits(items.length)} events and periods are drawn: filter the rows.`);
      items = items.slice(0, TIMELINE_ITEMS);
    }
    const colorOf = (lane: number) => this.color(lanes[lane], lane);
    const range = (i: { start: number; end: number | null }) => (i.end == null ? axis.write(i.start) : `${axis.write(i.start)} – ${axis.write(i.end)}`);
    const still = Boolean(this.opts.still);
    const periods = items.filter((i) => i.end != null);
    const events = items.filter((i) => i.end == null);
    const series: Record<string, unknown>[] = [];
    if (periods.length) {
      series.push({
        type: 'custom', name: 'periods', encode: { x: [0, 1], y: 2 },
        data: periods.map((i) => ({ value: [i.start, i.end, i.lane], name: i.name, range: range(i), extra: i.extra, itemStyle: { color: colorOf(i.lane) } })),
        renderItem: (params: any, api: any) => {
          const from = api.coord([api.value(0), api.value(2)]);
          const to = api.coord([api.value(1), api.value(2)]);
          const height = Math.max(6, Math.min(22, api.size([0, 1])[1] * 0.45));
          const width = Math.max(3, to[0] - from[0]);
          const children: Record<string, unknown>[] = [{ type: 'rect', shape: { x: from[0], y: from[1] - height / 2, width, height, r: 3 }, style: api.style() }];
          if (!still) {
            const label = periods[params.dataIndex]?.name ?? '';
            children.push({ type: 'text', style: { text: label, x: from[0] + width + 4, y: from[1], verticalAlign: 'middle', fill: theme.text, font: `12px ${theme.font}` }, silent: true });
          }
          return { type: 'group', children };
        },
      });
    }
    if (events.length) {
      series.push({
        type: 'scatter', name: 'events', symbol: 'diamond', symbolSize: still ? 6 : 11,
        data: events.map((i) => ({ value: [i.start, i.lane], name: i.name, range: range(i), extra: i.extra, itemStyle: { color: colorOf(i.lane) } })),
        // Above the mark: a period on the same lane puts its own words on the right of its bar.
        label: still ? { show: false } : { show: true, position: 'top', distance: 6, formatter: '{b}', color: theme.text, fontSize: 12 },
        labelLayout: { hideOverlap: true },
      });
    }
    const xAxis: Record<string, unknown> = { ...this.axisStyle(chart.xTitle), type: axis.type, scale: true, splitLine: { lineStyle: { color: theme.grid } } };
    if (!still) (xAxis.axisLabel as Record<string, unknown>).formatter = (v: number) => axis.write(v);
    const named = lanes.length > 1 || lanes[0] !== '';
    return {
      type: 'echarts', notes: this.notes, option: {
        ...this.base(), ...this.titles(),
        legend: { show: false },
        grid: { ...this.grid(1), ...(still ? {} : { right: 120 }) },
        tooltip: this.tooltip('item', (p: any) => {
          const d = p.data as { name: string; range: string; extra: string[] };
          return [`<b>${escapeHtml(d.name)}</b>`, escapeHtml(d.range), named ? escapeHtml(lanes[(p.value as number[])[p.seriesName === 'periods' ? 2 : 1]]) : '', ...d.extra.map(escapeHtml)].filter(Boolean).join('<br/>');
        }),
        xAxis,
        yAxis: { ...this.axisStyle(chart.yTitle, named), type: 'category', data: lanes.map((l) => l || ' '), inverse: true, splitLine: { show: false }, axisTick: { show: false } },
        series,
      },
    };
  }

  treemap(): Drawn {
    const { chart, t, theme } = this;
    const xi = this.idx(chart.x);
    const yi = this.idx(chart.y[0]);
    const gi = this.idx(chart.series);
    const partLabel = this.labeler(t.columns[xi], t.rows.map((r) => r[xi]));
    const groupLabel = gi >= 0 ? this.labeler(t.columns[gi], t.rows.map((r) => r[gi])) : null;
    // Group, then part: each part's values combined.
    const tree = new Map<string, { name: string; parts: Map<string, { name: string; v: number[] }> }>();
    let negative = 0;
    for (const r of t.rows) {
      if (r[xi] == null) continue;
      const v = r[yi];
      if (v == null || (typeof v !== 'number' && chart.combine !== 'count')) continue;
      const n = typeof v === 'number' ? v : 1;
      if (n < 0) { negative += 1; continue; }
      const gk = gi >= 0 ? cellText(r[gi]) || '—' : '';
      let g = tree.get(gk);
      if (!g) { g = { name: groupLabel ? groupLabel(r[gi]) || '—' : '', parts: new Map() }; tree.set(gk, g); }
      const pk = cellText(r[xi]);
      const part = g.parts.get(pk);
      if (part) part.v.push(n); else g.parts.set(pk, { name: partLabel(r[xi]), v: [n] });
    }
    if (negative) this.notes.push(`${negative} value${negative > 1 ? 's are' : ' is'} below zero and cannot be an area.`);
    let total = 0;
    let count = 0;
    const leaves = (g: { parts: Map<string, { name: string; v: number[] }> }, color: string | null) => [...g.parts.entries()]
      .map(([key, p], i) => ({ key, name: p.name, value: combine(p.v, chart.combine) ?? 0, i }))
      .filter((p) => p.value > 0)
      .sort((a, b) => b.value - a.value)
      .map((p) => { total += p.value; count += 1; return { name: p.name, value: p.value, itemStyle: { color: color ?? this.color(p.key, p.i) } }; });
    const data = gi >= 0
      ? [...tree.entries()].map(([key, g], i) => ({ name: g.name, children: leaves(g, this.color(key, i)) })).filter((g) => g.children.length)
      : leaves(tree.get('') ?? { parts: new Map() }, null);
    if (!count) return { type: 'problems', problems: ['No part has a size above zero.'] };
    if (count > CHART_LIMITS.categories) this.notes.push(`This treemap has ${count} parts: the smallest are hard to see; group or filter them.`);
    const pct = (v: number) => formatNumber(total ? (v / total) * 100 : 0, { style: 'percent', decimals: 0, unit: '', currency: '' }, chart.lang);
    const top = this.opts.titles ? 56 : 0;
    return {
      type: 'echarts', notes: this.notes, option: {
        ...this.base(), ...this.titles(),
        tooltip: this.tooltip('item', (p: any) => `${p.treePathInfo?.length > 2 ? `${escapeHtml(String(p.treePathInfo[1].name))} · ` : ''}${escapeHtml(String(p.name))}<br/><b>${escapeHtml(this.measure(p.value))}</b> (${escapeHtml(pct(p.value))})`),
        series: [{
          type: 'treemap', data, roam: false, nodeClick: false, animation: !this.opts.still,
          top, left: 0, right: 0, bottom: this.opts.titles && this.opts.caption ? 28 : 0,
          breadcrumb: { show: false },
          label: this.opts.still ? { show: false } : { show: true, color: theme.surface, fontSize: 12, formatter: (p: any) => `${p.name}\n${this.measure(p.value)}` },
          upperLabel: { show: gi >= 0 && !this.opts.still, height: 20, color: theme.text, backgroundColor: 'transparent' },
          levels: [
            { itemStyle: { borderColor: theme.surface, borderWidth: gi >= 0 ? 3 : 1, gapWidth: gi >= 0 ? 3 : 1 } },
            { itemStyle: { borderColor: theme.surface, borderWidth: 1, gapWidth: 1 } },
          ],
        }],
      },
    };
  }

  radar(): Drawn {
    const { chart, t, theme } = this;
    const yis = chart.y.map((y) => this.idx(y)).filter((i) => i >= 0);
    const xi = this.idx(chart.x);
    const label = xi >= 0 ? this.labeler(t.columns[xi], t.rows.map((r) => r[xi])) : null;
    const groups = new Map<string, { name: string; v: number[][] }>();
    for (const r of t.rows) {
      const key = xi >= 0 ? cellText(r[xi]) : '';
      if (xi >= 0 && r[xi] == null) continue;
      let g = groups.get(key);
      if (!g) { g = { name: label ? label(r[xi]) : chart.yTitle || chart.title || 'All rows', v: yis.map(() => []) }; groups.set(key, g); }
      yis.forEach((yi, k) => { const v = r[yi]; if (typeof v === 'number') g!.v[k].push(v); });
    }
    let entries = [...groups.entries()].map(([key, g]) => ({ key, name: g.name, values: g.v.map((v) => combine(v, chart.combine === 'count' ? 'mean' : chart.combine)) }));
    if (entries.length > CHART_LIMITS.series) {
      this.notes.push(`Only the first ${CHART_LIMITS.series} of ${entries.length} shapes are drawn.`);
      entries = entries.slice(0, CHART_LIMITS.series);
    }
    if (entries.length > 5) this.notes.push(`${entries.length} shapes overlap: past five, compare them with bars.`);
    const plain: NumberFormat = { style: 'plain', decimals: null, unit: '', currency: '' };
    // Each measure has its own scale, from zero (or its lowest) to a round top.
    const indicator = yis.map((yi, k) => {
      const vals = entries.map((e) => e.values[k]).filter((v): v is number => v != null);
      const hi = Math.max(0, ...vals);
      const lo = Math.min(0, ...vals);
      const step = niceStep((hi - lo) / 4 || 1);
      return { name: t.columns[yi].name, max: Math.ceil(hi / step) * step || step, min: Math.floor(lo / step) * step };
    });
    return {
      type: 'echarts', notes: this.notes, option: {
        ...this.base(), ...this.titles(),
        legend: this.legend(entries.length),
        tooltip: this.tooltip('item', (p: any) => [`${p.marker}<b>${escapeHtml(String(p.name))}</b>`, ...indicator.map((ind, k) => `${escapeHtml(ind.name)}: ${escapeHtml(p.value[k] == null ? '—' : formatNumber(p.value[k], chart.number, chart.lang))}`)].join('<br/>')),
        radar: {
          indicator, shape: 'polygon', radius: this.opts.still ? '80%' : '62%', center: ['50%', this.opts.titles ? '58%' : '55%'],
          axisName: { show: !this.opts.still, color: theme.faint },
          splitLine: { lineStyle: { color: theme.grid } }, splitArea: { show: false }, axisLine: { lineStyle: { color: theme.axis } },
          axisLabel: { show: false, formatter: (v: number) => formatNumber(v, plain, chart.lang) },
        },
        series: [{
          type: 'radar', emphasis: { focus: 'series' }, symbolSize: this.opts.still ? 2 : 5,
          data: entries.map((e, i) => {
            const color = this.color(e.key, i);
            return { name: e.name, value: e.values, itemStyle: { color }, lineStyle: { color, width: this.opts.still ? 1.5 : 2 }, areaStyle: { color, opacity: 0.12 } };
          }),
        }],
      },
    };
  }

  boxplot(): Drawn {
    const { chart, t, theme } = this;
    const yi = this.idx(chart.y[0]);
    const xi = this.idx(chart.x);
    const label = xi >= 0 ? this.labeler(t.columns[xi], t.rows.map((r) => r[xi])) : null;
    const groups = new Map<string, { x: Cell; v: number[] }>();
    for (const r of t.rows) {
      const v = r[yi];
      if (typeof v !== 'number' || (xi >= 0 && r[xi] == null)) continue;
      const key = xi >= 0 ? cellText(r[xi]) : '';
      const g = groups.get(key);
      if (g) g.v.push(v); else groups.set(key, { x: xi >= 0 ? r[xi] : null, v: [v] });
    }
    let list = [...groups.values()];
    if (!list.length) return { type: 'problems', problems: [`“${chart.y[0]}” has no numbers.`] };
    const xCol = xi >= 0 ? t.columns[xi] : null;
    if (xCol?.type === 'date' || xCol?.type === 'number') list.sort((a, b) => (cellText(a.x) < cellText(b.x) ? -1 : 1));
    if (list.length > CHART_LIMITS.categories) {
      this.notes.push(`Only the first ${CHART_LIMITS.categories} of ${list.length} boxes are drawn.`);
      list = list.slice(0, CHART_LIMITS.categories);
    }
    const names = list.map((g) => (label ? label(g.x) : chart.y[0]));
    const outliers: number[][] = [];
    const boxes = list.map((g, k) => {
      const s = [...g.v].sort((a, b) => a - b);
      const q1 = quantile(s, 0.25);
      const q3 = quantile(s, 0.75);
      const reach = 1.5 * (q3 - q1);
      const inside = s.filter((v) => v >= q1 - reach && v <= q3 + reach);
      for (const v of s) if (v < q1 - reach || v > q3 + reach) outliers.push([k, v]);
      return [inside[0] ?? s[0], q1, quantile(s, 0.5), q3, inside[inside.length - 1] ?? s[s.length - 1], s.length];
    });
    const small = list.filter((g) => g.v.length < 5).length;
    if (small) this.notes.push(`${small} box${small > 1 ? 'es are' : ' is'} drawn from fewer than five values: read ${small > 1 ? 'them' : 'it'} with care.`);
    const color = this.theme.palette[0];
    const valueAxis: Record<string, unknown> = { ...this.axisStyle(chart.yTitle || chart.y[0]), type: 'value', scale: true };
    if (!this.opts.still) (valueAxis.axisLabel as Record<string, unknown>).formatter = (v: number) => this.value(v);
    return {
      type: 'echarts', notes: this.notes, option: {
        ...this.base(), ...this.titles(),
        legend: { show: false },
        grid: this.grid(1),
        tooltip: this.tooltip('item', (p: any) => {
          if (p.seriesType === 'scatter') return `${escapeHtml(names[p.value[0]])}<br/>${escapeHtml(this.value(p.value[1]))}`;
          const [, low, q1, median, q3, high] = p.value as number[];
          const n = boxes[p.dataIndex][5];
          return [`<b>${escapeHtml(names[p.dataIndex])}</b> (${escapeHtml(this.count(n))})`, `Median: ${escapeHtml(this.value(median))}`,
            `Middle half: ${escapeHtml(this.value(q1))} – ${escapeHtml(this.value(q3))}`, `Range: ${escapeHtml(this.value(low))} – ${escapeHtml(this.value(high))}`].join('<br/>');
        }),
        xAxis: { ...this.axisStyle(chart.xTitle, xi >= 0), type: 'category', data: names, splitLine: { show: false } },
        yAxis: valueAxis,
        series: [
          { type: 'boxplot', data: boxes.map((b) => b.slice(0, 5)), itemStyle: { color: theme.surface, borderColor: color, borderWidth: 1.5 }, boxWidth: [8, 48] },
          { type: 'scatter', data: outliers, symbolSize: this.opts.still ? 3 : 6, itemStyle: { color, opacity: 0.7 } },
        ],
      },
    };
  }

  sankey(): Drawn {
    const { chart, t, theme } = this;
    const fi = this.idx(chart.x);
    const ti = this.idx(chart.series);
    const vi = this.idx(chart.y[0]);
    const fromLabel = this.labeler(t.columns[fi], t.rows.map((r) => r[fi]));
    const toLabel = this.labeler(t.columns[ti], t.rows.map((r) => r[ti]));
    const flows = new Map<string, { source: string; target: string; v: number[] }>();
    const names = new Map<string, string>();
    let selfLoops = 0;
    let negative = 0;
    for (const r of t.rows) {
      if (r[fi] == null || r[ti] == null) continue;
      const v = r[vi];
      if (v == null || (typeof v !== 'number' && chart.combine !== 'count')) continue;
      const n = typeof v === 'number' ? v : 1;
      if (n <= 0) { negative += 1; continue; }
      const source = cellText(r[fi]);
      const target = cellText(r[ti]);
      if (source === target) { selfLoops += 1; continue; }
      names.set(source, fromLabel(r[fi]));
      names.set(target, toLabel(r[ti]));
      const k = `${source}\u0000${target}`;
      const f = flows.get(k);
      if (f) f.v.push(n); else flows.set(k, { source, target, v: [n] });
    }
    if (selfLoops) this.notes.push(`${selfLoops} flow${selfLoops > 1 ? 's go' : ' goes'} from a place to itself, and ${selfLoops > 1 ? 'are' : 'is'} left out.`);
    if (negative) this.notes.push(`${negative} flow${negative > 1 ? 's are' : ' is'} zero or below, and left out.`);
    let links = [...flows.values()].map((f) => ({ source: f.source, target: f.target, value: combine(f.v, chart.combine) ?? 0 })).filter((l) => l.value > 0);
    if (!links.length) return { type: 'problems', problems: ['No row has a from, a to and an amount above zero.'] };
    links.sort((a, b) => b.value - a.value);
    if (links.length > FLOW_LINKS) {
      this.notes.push(`Only the ${FLOW_LINKS} largest of ${links.length} flows are drawn.`);
      links = links.slice(0, FLOW_LINKS);
    }
    // Flows that come back where they started cannot be drawn left to right: each side is
    // then its own column of places ("France" as a start and as an end).
    const loop = flowLoop(links);
    const sideOf = (n: string, end: boolean) => (loop ? `${end ? '\u0002' : '\u0001'}${n}` : n);
    if (loop) {
      this.notes.push(`Some flows come back where they started (${loop.map((n) => names.get(n) ?? n).join(' → ')}): starts and ends are drawn apart.`);
      links = links.map((l) => ({ ...l, source: sideOf(l.source, false), target: sideOf(l.target, true) }));
    }
    const plain = (id: string) => (loop ? id.slice(1) : id);
    const ids = [...new Set(links.flatMap((l) => [l.source, l.target]))];
    if (ids.length > FLOW_NODES) {
      this.notes.push(`These flows join ${ids.length} places: past ${FLOW_NODES}, filter or group them.`);
    }
    const nodes = ids.map((id, i) => ({ name: id, itemStyle: { color: this.color(plain(id), i), borderColor: theme.surface } }));
    const shown = (id: string) => names.get(plain(id)) ?? plain(id);
    return {
      type: 'echarts', notes: this.notes, option: {
        ...this.base(), ...this.titles(),
        tooltip: this.tooltip('item', (p: any) => (p.dataType === 'edge'
          ? `${escapeHtml(shown(p.data.source))} → ${escapeHtml(shown(p.data.target))}<br/><b>${escapeHtml(this.measure(p.data.value))}</b>`
          : `<b>${escapeHtml(shown(p.name))}</b><br/>${escapeHtml(this.measure(p.value))}`)),
        series: [{
          type: 'sankey', data: nodes, links, nodeAlign: 'justify', draggable: false,
          top: this.opts.titles ? 56 : 8, bottom: this.opts.titles && this.opts.caption ? 32 : 8, left: 8, right: this.opts.still ? 8 : 120,
          nodeWidth: this.opts.still ? 6 : 14, nodeGap: this.opts.still ? 4 : 10,
          emphasis: { focus: 'adjacency' },
          lineStyle: { color: 'gradient', opacity: 0.35, curveness: 0.5 },
          label: this.opts.still ? { show: false } : { show: true, color: theme.text, fontSize: 12, formatter: (p: any) => shown(p.name) },
        }],
      },
    };
  }

  waterfall(): Drawn {
    const { chart, t, theme } = this;
    const xi = this.idx(chart.x);
    const yi = this.idx(chart.y[0]);
    const label = this.labeler(t.columns[xi], t.rows.map((r) => r[xi]));
    const steps = new Map<string, { name: string; v: number[] }>();
    for (const r of t.rows) {
      if (r[xi] == null) continue;
      const v = r[yi];
      if (v == null || (typeof v !== 'number' && chart.combine !== 'count')) continue;
      const k = cellText(r[xi]);
      const n = typeof v === 'number' ? v : 1;
      const s = steps.get(k);
      if (s) s.v.push(n); else steps.set(k, { name: label(r[xi]), v: [n] });
    }
    let list = [...steps.values()].map((s) => ({ name: s.name, change: combine(s.v, chart.combine) ?? 0 }));
    if (!list.length) return { type: 'problems', problems: [`“${chart.y[0]}” has no numbers.`] };
    if (list.length > CHART_LIMITS.categories) {
      this.notes.push(`Only the first ${CHART_LIMITS.categories} of ${list.length} steps are drawn.`);
      list = list.slice(0, CHART_LIMITS.categories);
    }
    // Each step floats from the running total before it to the one after; the total last, from zero.
    let running = 0;
    const bars = list.map((s, i) => {
      const from = running;
      running += s.change;
      return { i, from, to: running, change: s.change, kind: s.change >= 0 ? 'up' : 'down' };
    });
    bars.push({ i: bars.length, from: 0, to: running, change: running, kind: 'total' });
    const names = [...list.map((s) => s.name), TOTAL[chart.lang] ?? 'Total'];
    // Rises and falls in the diverging pair, the total apart, in grey.
    const colors = { up: theme.diverging[2], down: theme.diverging[0], total: theme.axis } as const;
    const lo = Math.min(0, ...bars.map((b) => Math.min(b.from, b.to)));
    const hi = Math.max(0, ...bars.map((b) => Math.max(b.from, b.to)));
    const valueAxis: Record<string, unknown> = { ...this.axisStyle(chart.yTitle), type: 'value', min: lo, max: hi === lo ? lo + 1 : hi, scale: false };
    if (!this.opts.still) (valueAxis.axisLabel as Record<string, unknown>).formatter = (v: number) => this.value(v);
    const still = Boolean(this.opts.still);
    return {
      type: 'echarts', notes: this.notes, option: {
        ...this.base(), ...this.titles(),
        legend: { show: false },
        grid: this.grid(1),
        tooltip: this.tooltip('item', (p: any) => {
          const b = bars[p.dataIndex];
          const sign = b.kind !== 'total' && b.change > 0 ? '+' : '';
          return `<b>${escapeHtml(names[b.i])}</b><br/>${escapeHtml(sign + this.value(b.change))}${b.kind === 'total' ? '' : `<br/>${escapeHtml(this.value(b.to))}`}`;
        }),
        xAxis: { ...this.axisStyle(chart.xTitle), type: 'category', data: names, splitLine: { show: false } },
        yAxis: valueAxis,
        series: [{
          type: 'custom', encode: { x: 0, y: [1, 2] },
          data: bars.map((b) => ({ value: [b.i, b.from, b.to], itemStyle: { color: colors[b.kind as keyof typeof colors] } })),
          renderItem: (params: any, api: any) => {
            const a = api.coord([api.value(0), api.value(1)]);
            const z = api.coord([api.value(0), api.value(2)]);
            const width = api.size([1, 0])[0] * 0.6;
            const top = Math.min(a[1], z[1]);
            const children: Record<string, unknown>[] = [{ type: 'rect', shape: { x: a[0] - width / 2, y: top, width, height: Math.max(1, Math.abs(z[1] - a[1])) }, style: api.style() }];
            if (!still) {
              const b = bars[params.dataIndex];
              const text = `${b.kind !== 'total' && b.change > 0 ? '+' : ''}${this.value(b.change)}`;
              children.push({ type: 'text', style: { text, x: a[0], y: top - 4, align: 'center', verticalAlign: 'bottom', fill: theme.text, font: `11px ${theme.font}` }, silent: true });
            }
            return { type: 'group', children };
          },
        }],
      },
    };
  }
}
