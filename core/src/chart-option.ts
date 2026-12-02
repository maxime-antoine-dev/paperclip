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
  }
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
}
