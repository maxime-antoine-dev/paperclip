import { describe, expect, it } from 'vitest';
import { drawChart, escapeHtml, TABLE_ROWS, type ChartTheme } from '../src/chart-option.ts';
import {
  chartProblems, cleanChart, colorDistance, colorTargets, colorWarnings, contrast, emptyChart, formatDate, formatNumber, kindFits, renameColumn, suggestRoles,
  type Chart,
} from '../src/charts.ts';
import { readData, type Table } from '../src/data.ts';
import { cleanStep, runSteps } from '../src/steps.ts';

const theme: ChartTheme = {
  palette: ['#0072b2', '#e69f00', '#009e73', '#d55e00', '#cc79a7', '#56b4e9', '#f0e442', '#555555'],
  muted: '#cccccc', sequential: ['#eeeeee', '#0b4f80'], diverging: ['#d55e00', '#f3f3f0', '#0072b2'],
  text: '#1c1d1f', faint: '#93969b', grid: '#e2e2dd', axis: '#8a8c90', surface: '#ffffff', font: 'sans-serif',
};

const table = (csv: string): Table => readData(csv, 'csv').table;
const series = table('date,country,rate\n2024-01-01,France,1.5\n2024-02-01,France,1.7\n2024-01-01,Italy,0.9\n2024-02-01,Italy,1\n');
const chart = (over: Partial<Chart>): Chart => cleanChart({ ...emptyChart(), ...over });

describe('the chart format', () => {
  it('fills in defaults, drops what it does not know, and keeps colours safe', () => {
    const c = cleanChart({ kind: 'line', x: 'date', y: 'rate', colors: { France: '#ABCDEF', Italy: 'red; background:url(x)', Spain: 'chart-3' }, evil: true });
    expect(c).toMatchObject({ v: 1, kind: 'line', x: 'date', y: ['rate'], combine: 'sum', legend: 'top', lang: 'en', steps: [], read: {} });
    expect(c.colors).toEqual({ France: '#abcdef', Spain: 'chart-3' });
    expect('evil' in c).toBe(false);
  });

  it('refuses what cannot be stored', () => {
    expect(() => cleanChart({ kind: 'sunburst' })).toThrow('Unknown kind of chart');
    expect(() => cleanChart({ kind: 'line', v: 2 })).toThrow('newer version');
    expect(() => cleanChart({ kind: 'line', yMin: 5, yMax: 1 })).toThrow('start below');
    expect(() => cleanChart({ kind: 'bar', steps: [{ do: 'compute', name: 'x', formula: '1 +' }] })).toThrow('ends too early');
    expect(() => cleanChart({ kind: 'bar', steps: Array.from({ length: 40 }, (_, i) => ({ do: 'replace', column: 'c'.repeat(120), from: `${i}`.repeat(200).slice(0, 200), to: 'y'.repeat(200) })) })).toThrow('at most 20 KB');
  });

  it('offers only the kinds the columns allow, with the reason for the others', () => {
    const words = table('a,b\nx,y\nz,w\n');
    expect(kindFits('line', series)).toEqual({ ok: true });
    expect(kindFits('scatter', series)).toEqual({ ok: false, reason: 'A scatter needs two number columns.' });
    expect(kindFits('bar', words).ok).toBe(false);
    expect(kindFits('table', words)).toEqual({ ok: true });
  });

  it('guesses roles, and sees long data as one series per category', () => {
    const c = suggestRoles(emptyChart('line'), series);
    expect(c).toMatchObject({ x: 'date', y: ['rate'], series: 'country' });
    // A role that no longer fits is dropped for a guess.
    expect(suggestRoles({ ...c, kind: 'scatter' }, series)).toMatchObject({ x: '', y: ['rate'] });
    expect(suggestRoles(emptyChart('pie'), series)).toMatchObject({ x: 'country', y: ['rate'] });
  });

  it('says what stops a chart from being drawn', () => {
    expect(chartProblems(chart({ kind: 'line', x: 'country', y: ['rate'] }), series)).toEqual(['“country” is a category column; X axis takes dates or numbers.']);
    expect(chartProblems(chart({ kind: 'bar', x: 'gone', y: [] }), series)).toEqual(['There is no column “gone” any more (Bars).', 'Pick a column for length.']);
  });
});

describe('numbers, dates and colours, by rule', () => {
  const plain = { style: 'plain' as const, decimals: null, unit: '', currency: 'EUR' };

  it('writes numbers the way each language does', () => {
    expect(formatNumber(1234.5, plain, 'en')).toBe('1,234.5');
    expect(formatNumber(1234.5, plain, 'fr')).toBe('1 234,5');
    expect(formatNumber(1234.5, { ...plain, style: 'percent' }, 'fr')).toBe('1 234,5 %');
    expect(formatNumber(12.5, { ...plain, style: 'percent' }, 'en')).toBe('12.5%');
    expect(formatNumber(-3.456, { ...plain, style: 'currency', decimals: 2 }, 'en')).toBe('−€3.46');
    expect(formatNumber(3.456, { ...plain, style: 'currency', decimals: 2 }, 'de')).toBe('3,46 €');
    expect(formatNumber(1500000, { ...plain, unit: 'km' }, 'en')).toBe('1,500,000 km');
    expect(formatNumber(0.00123, plain, 'en')).toBe('0.0012');
    expect(formatNumber(2010, plain, 'en', { year: true })).toBe('2010');
  });

  it('writes dates to their grain', () => {
    expect(formatDate('2026-12-02', 'day', 'en')).toBe('Dec 2, 2026');
    expect(formatDate('2026-12-02', 'day', 'fr')).toBe('2 déc. 2026');
    expect(formatDate('2026-12-01', 'month', 'de')).toBe('Dez. 2026');
    expect(formatDate('2026-01-01', 'year', 'fr')).toBe('2026');
  });

  it('warns about colours that are hard to tell apart or to see', () => {
    expect(contrast('#ffffff', '#000000')).toBeCloseTo(21);
    expect(colorDistance('#0072b2', '#0073b3')).toBeLessThan(1);
    expect(colorWarnings([{ name: 'A', color: '#0072b2' }, { name: 'B', color: '#0074b4' }, { name: 'C', color: '#fdfdfd' }], '#ffffff'))
      .toEqual(['“A” and “B” are hard to tell apart.', '“C” barely shows on the background.']);
  });

  it('names what can be coloured: series, slices, or the bars of one series sharing a colour', () => {
    expect(colorTargets(chart({ kind: 'line', x: 'date', y: ['rate'], series: 'country' }), series)).toEqual({ names: ['France', 'Italy'], shared: false });
    expect(colorTargets(chart({ kind: 'bar', x: 'country', y: ['rate'] }), series)).toEqual({ names: ['France', 'Italy'], shared: true });
    expect(colorTargets(chart({ kind: 'heatmap', x: 'date', series: 'country', y: ['rate'] }), series).names).toEqual([]);
  });
});

describe('drawing', () => {
  it('quotes font names with single quotes, which an SVG attribute can hold', () => {
    const years = readData('year,v\n2019,1\n2020,2\n', 'csv').table;
    const d = drawChart(chart({ kind: 'line', x: 'year', y: ['v'] }), years, { ...theme, font: 'ui-sans-serif, "Segoe UI", Arial' });
    if (d.type !== 'echarts') throw new Error(d.type);
    expect((d.option.textStyle as any).fontFamily).toBe("ui-sans-serif, 'Segoe UI', Arial");
  });

  it('gives an axis of years whole ticks, written without separators', () => {
    const years = readData('year,v\n2019,1\n2020,2\n2021,3\n', 'csv').table;
    const d = drawChart(chart({ kind: 'line', x: 'year', y: ['v'] }), years, theme);
    if (d.type !== 'echarts') throw new Error(d.type);
    expect((d.option.xAxis as any).minInterval).toBe(1);
    expect((d.option.xAxis as any).axisLabel.formatter(2020)).toBe('2020');
    // A still picture (a card) spans the years too, not 0 to 2021.
    const still = drawChart(chart({ kind: 'line', x: 'year', y: ['v'] }), years, theme, { still: true });
    if (still.type !== 'echarts') throw new Error(still.type);
    expect(still.option.xAxis).toMatchObject({ min: 'dataMin', max: 'dataMax' });
  });

  it('draws one line per country on a time axis, coloured from the palette, with an escaped tooltip', () => {
    const d = drawChart(chart({ kind: 'line', x: 'date', y: ['rate'], series: 'country', colors: { Italy: 'chart-4' } }), series, theme);
    expect(d.type).toBe('echarts');
    if (d.type !== 'echarts') return;
    const s = d.option.series as any[];
    expect(s.map((x) => [x.name, x.itemStyle.color])).toEqual([['France', '#0072b2'], ['Italy', '#d55e00']]);
    expect(s[0].data).toEqual([[Date.UTC(2024, 0, 1), 1.5], [Date.UTC(2024, 1, 1), 1.7]]);
    expect((d.option.xAxis as any).type).toBe('time');
    // Axis lines and ticks take the axis colour (3:1 against the page); the grid stays faint.
    const y = d.option.yAxis as any;
    expect([y.axisLine.lineStyle.color, y.axisTick.lineStyle.color, y.splitLine.lineStyle.color]).toEqual(['#8a8c90', '#8a8c90', '#e2e2dd']);
    const tip = (d.option.tooltip as any).formatter([{ marker: '', seriesName: '<i>x</i>', value: [Date.UTC(2024, 1, 1), 1.7] }]);
    expect(tip).toBe('Feb 2024<br/>&lt;i&gt;x&lt;/i&gt;&nbsp;&nbsp;<b>1.7</b>');
  });

  it('greys all but the highlighted series, and starts bars at zero', () => {
    const d = drawChart(chart({ kind: 'bar', x: 'country', y: ['rate'], combine: 'mean', highlight: 'Italy', yMin: 0.5 }), series, theme);
    if (d.type !== 'echarts') throw new Error(d.type);
    const bars = (d.option.series as any[])[0].data;
    expect(bars.map((b: any) => [Number(b.value.toFixed(6)), b.itemStyle.color])).toEqual([[1.6, '#cccccc'], [0.95, '#0072b2']]);
    expect((d.option.yAxis as any).min).toBe(0);
    expect((d.option.yAxis as any).scale).toBe(false);
  });

  it('reads dates in UTC, whatever the zone of the browser', () => {
    const d = drawChart(chart({ kind: 'line', x: 'date', y: ['rate'], series: 'country' }), series, theme);
    expect(d.type === 'echarts' && d.option.useUTC).toBe(true);
  });

  it('colours a series as the colour swatches list it, even when its first value is empty', () => {
    const t = table('x,s,v\n1,B,\n1,A,2\n2,B,3\n2,A,4\n');
    const c = chart({ kind: 'line', x: 'x', y: ['v'], series: 's' });
    expect(colorTargets(c, t).names).toEqual(['B', 'A']);
    const d = drawChart(c, t, theme);
    if (d.type !== 'echarts') throw new Error(d.type);
    expect((d.option.series as any[]).map((x) => [x.name, x.itemStyle.color])).toEqual([['A', '#e69f00'], ['B', '#0072b2']]);
  });

  it('never puts bars on a log scale', () => {
    const d = drawChart(chart({ kind: 'bar', x: 'country', y: ['rate'], log: true }), series, theme);
    if (d.type !== 'echarts') throw new Error(d.type);
    expect((d.option.yAxis as any).type).toBe('value');
    expect(d.notes).toEqual([]);
  });

  it('shows the first rows of a long table, and says so', () => {
    const t = table(`n\n${Array.from({ length: TABLE_ROWS + 20 }, (_, i) => i).join('\n')}\n`);
    const d = drawChart(chart({ kind: 'table' }), t, theme);
    if (d.type !== 'table') throw new Error(d.type);
    expect(d.rows).toHaveLength(TABLE_ROWS);
    expect(d.notes).toEqual(['Only the first 500 of 520 rows are shown: filter or group them.']);
  });

  it('draws a still picture without tooltip, legend or labels', () => {
    const d = drawChart(chart({ kind: 'line', x: 'date', y: ['rate'], series: 'country' }), series, theme, { still: true });
    if (d.type !== 'echarts') throw new Error(d.type);
    expect(d.option).toMatchObject({ animation: false, legend: { show: false }, tooltip: { show: false }, xAxis: { show: false } });
  });

  it('samples a line past the point limit and says so', () => {
    const rows = Array.from({ length: 6000 }, (_, i) => `${i},${i % 7}`).join('\n');
    const d = drawChart(chart({ kind: 'line', x: 'x', y: ['y'] }), table(`x,y\n${rows}`), theme);
    if (d.type !== 'echarts') throw new Error(d.type);
    expect(((d.option.series as any[])[0].data as unknown[]).length).toBeLessThanOrEqual(5000);
    expect(d.notes[0]).toMatch(/too many to draw: one in 2 is shown/);
  });

  it('warns on a pie of many slices, and draws a histogram, a heatmap, a table and a big number', () => {
    const many = table(`c,v\n${Array.from({ length: 8 }, (_, i) => `k${i},${i + 1}`).join('\n')}`);
    const pie = drawChart(chart({ kind: 'pie', x: 'c', y: ['v'], sort: 'desc' }), many, theme);
    expect(pie.type === 'echarts' && pie.notes).toEqual(['This pie has 8 slices: past six, bars are easier to read.']);
    const hist = drawChart(chart({ kind: 'histogram', y: ['v'], bins: 4 }), many, theme);
    expect(hist.type === 'echarts' && ((hist.option.series as any[])[0].data as number[]).reduce((s, x) => s + x, 0)).toBe(8);
    const heat = drawChart(chart({ kind: 'heatmap', x: 'date', series: 'country', y: ['rate'] }), series, theme);
    expect(heat.type === 'echarts' && (heat.option.series as any[])[0].data).toHaveLength(4);
    const tab = drawChart(chart({ kind: 'table', lang: 'fr' }), series, theme);
    // Monthly data: dates are written to the month.
    expect(tab.type === 'table' && tab.rows[0]).toEqual(['janv. 2024', 'France', '1,5']);
    const big = drawChart(chart({ kind: 'number', y: ['rate'], x: 'date', combine: 'sum' }), series, theme);
    expect(big).toMatchObject({ type: 'number', value: '2.7', label: 'rate, Feb 2024', change: '+0.3 (+12.5%) since Jan 2024', trend: 1 });
  });

  it('says why nothing is drawn', () => {
    expect(drawChart(chart({ kind: 'line', x: 'date', y: [] }), series, theme)).toEqual({ type: 'problems', problems: ['Pick a column for y axis.'] });
    expect(drawChart(chart({ kind: 'table' }), { columns: series.columns, rows: [] }, theme).type).toBe('problems');
    expect(escapeHtml(`<a href="x">'&'</a>`)).toBe('&lt;a href=&quot;x&quot;&gt;&#39;&amp;&#39;&lt;/a&gt;');
  });
});

describe('renaming a column the chart uses', () => {
  it('takes the roles, and the colours of y columns, to the new name', () => {
    const c = chart({ kind: 'line', x: 'date', y: ['rate', 'gdp'], colors: { rate: 'chart-2' }, highlight: 'rate' });
    expect(renameColumn(c, 'rate', 'Rate (%)')).toMatchObject({ x: 'date', y: ['Rate (%)', 'gdp'], colors: { 'Rate (%)': 'chart-2' }, highlight: 'Rate (%)' });
    const bySeries = chart({ kind: 'line', x: 'date', y: ['rate'], series: 'country', colors: { rate: 'chart-2' } });
    // Colours there name countries, not columns: a country called "rate" keeps its colour.
    expect(renameColumn(bySeries, 'country', 'Country')).toMatchObject({ series: 'Country', colors: { rate: 'chart-2' } });
    expect(renameColumn(c, 'rate', '')).toBe(c);
  });
});

describe('guessing roles around years', () => {
  it('puts years on the x axis and measures on y, then a line per category of long data', () => {
    const wide = readData('Pays;2019;2020\nFrance;1,3;-7,8\nItalie;0,5;-9\n', 'csv').table;
    const long = runSteps(wide, [cleanStep({ do: 'longer', keep: ['Pays'], names: 'Année', values: 'Croissance' })]).table;
    const bar = suggestRoles(emptyChart('bar'), long);
    expect(bar).toMatchObject({ x: 'Pays', y: ['Croissance'] });
    const line = suggestRoles({ ...bar, kind: 'line' }, long);
    expect(line).toMatchObject({ x: 'Année', y: ['Croissance'], series: 'Pays' });
  });
});
