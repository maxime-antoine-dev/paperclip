// Lot 35: a chronology, a treemap, a radar, a box plot, flows and a waterfall: what each
// needs from the table, the roles guessed, and what is drawn.

import { describe, expect, it } from 'vitest';
import { drawChart, flowLoop, quantile, type ChartTheme } from '../src/chart-option.ts';
import { chartProblems, cleanChart, colorTargets, emptyChart, kindFits, renameColumn, suggestRoles, type Chart } from '../src/charts.ts';
import { readData, type Table } from '../src/data.ts';
import { chartColumns } from '../src/publishing.ts';

const theme: ChartTheme = {
  palette: ['#0072b2', '#e69f00', '#009e73', '#d55e00', '#cc79a7', '#56b4e9', '#f0e442', '#555555'],
  muted: '#cccccc', sequential: ['#eeeeee', '#0b4f80'], diverging: ['#d55e00', '#f3f3f0', '#0072b2'],
  text: '#1c1d1f', faint: '#93969b', grid: '#e2e2dd', axis: '#8a8c90', surface: '#ffffff', font: 'sans-serif',
};
const table = (csv: string): Table => readData(csv, 'csv').table;
const chart = (over: Partial<Chart>): Chart => cleanChart({ ...emptyChart(), ...over });
// eslint-disable-next-line @typescript-eslint/no-explicit-any
const option = (c: Chart, t: Table): any => {
  const d = drawChart(c, t, theme);
  if (d.type !== 'echarts') throw new Error(JSON.stringify(d));
  return { ...d.option, notes: d.notes };
};

const events = table('start,end,event,player\n1991-12-01,,Polgár becomes a grandmaster,Polgár\n1978-01-01,1991-12-01,Chiburdanidze is champion,Chiburdanidze\n2001-01-01,2004-12-31,Women\'s ratings rise,\n2005-05-01,2003-01-01,Wrong way round,Polgár\n');
const parts = table('region,club,members\nNorth,Lille,120\nNorth,Arras,40\nSouth,Nice,200\nSouth,Arles,-5\n');
const profiles = table('player,attack,defence,endgame,speed\nAnna,8,6,7,9\nBea,5,9,8,4\nAnna,6,6,7,7\n');
const ratings = table('group,rating\nWomen,1500\nWomen,1600\nWomen,1550\nWomen,1580\nWomen,2400\nMen,1700\nMen,1650\n');
const flows = table('from,to,players\nClub,League,100\nLeague,Pro,20\nClub,Quit,60\nClub,League,10\nPro,Pro,3\n');
const steps = table('step,change\nStart,100\nJoined,30\nLeft,-50\nJoined,5\n');

describe('the kinds of lot 35', () => {
  it('says which tables allow each kind, and why not', () => {
    expect(kindFits('timeline', events)).toEqual({ ok: true });
    expect(kindFits('timeline', table('a,b\n1,2\n'))).toMatchObject({ ok: false, reason: expect.stringContaining('name what happened') });
    expect(kindFits('radar', parts)).toMatchObject({ ok: false, reason: expect.stringContaining('three number columns') });
    expect(kindFits('radar', profiles)).toEqual({ ok: true });
    expect(kindFits('sankey', flows)).toEqual({ ok: true });
    expect(kindFits('sankey', ratings).ok).toBe(false);
    expect(kindFits('treemap', parts)).toEqual({ ok: true });
    expect(kindFits('boxplot', ratings)).toEqual({ ok: true });
    expect(kindFits('waterfall', steps)).toEqual({ ok: true });
  });

  it('guesses the roles each kind needs, and checks what the columns cannot do', () => {
    expect(suggestRoles(chart({ kind: 'timeline' }), events)).toMatchObject({ x: 'start', label: 'event' });
    expect(suggestRoles(chart({ kind: 'sankey' }), flows)).toMatchObject({ x: 'from', series: 'to', y: ['players'] });
    expect(suggestRoles(chart({ kind: 'radar' }), profiles).y).toEqual(['attack', 'defence', 'endgame', 'speed']);
    expect(chartProblems(chart({ kind: 'radar', y: ['attack', 'defence'] }), profiles)).toEqual(['A radar needs three measures or more: pick more columns for the measures.']);
    expect(chartProblems(chart({ kind: 'sankey', x: 'from', series: 'from', y: ['players'] }), flows)).toContain('Flows need two different columns: where they come from, and where they go.');
    expect(chartProblems(chart({ kind: 'timeline', x: 'start', label: 'player' }), events)).toEqual([]);
    expect(chartProblems(chart({ kind: 'timeline', x: 'start', label: 'player', end: 'event' }), events)[0]).toMatch(/“event” is a category column; Until \(a period\) takes dates or numbers/);
    // A renamed column follows in every role; a published chart keeps the end column.
    expect(renameColumn(chart({ kind: 'timeline', x: 'start', end: 'end', label: 'event' }), 'end', 'until').end).toBe('until');
    expect(chartColumns(chart({ kind: 'timeline', x: 'start', end: 'end', label: 'event', series: 'player' }), events)).toEqual(['start', 'event', 'end', 'player']);
  });

  it('draws a chronology: periods as bars, events as marks, in lanes, a period that ends before it starts as an event', () => {
    const o = option(chart({ kind: 'timeline', x: 'start', end: 'end', label: 'event', series: 'player' }), events);
    expect(o.yAxis.data).toEqual(['Polgár', 'Chiburdanidze', '—']);
    const [periods, marks] = o.series;
    expect(periods.type).toBe('custom');
    expect(periods.data.map((d: { name: string }) => d.name)).toEqual(['Chiburdanidze is champion', 'Women\'s ratings rise']);
    expect(marks.type).toBe('scatter');
    expect(marks.data.map((d: { name: string; range: string }) => [d.name, d.range])).toEqual([['Polgár becomes a grandmaster', 'Dec 1, 1991'], ['Wrong way round', 'May 1, 2005']]);
    expect(o.notes).toEqual(['1 period ends before it starts: drawn as an event at the start.']);
    expect(colorTargets(chart({ kind: 'timeline', series: 'player' }), events).names).toEqual(['Polgár', 'Chiburdanidze']);
  });

  it('draws a treemap of groups and parts, biggest first, leaving out what is below zero', () => {
    const o = option(chart({ kind: 'treemap', x: 'club', y: ['members'], series: 'region' }), parts);
    expect(o.series[0].data.map((g: { name: string; children: { name: string; value: number }[] }) => [g.name, g.children.map((c) => `${c.name} ${c.value}`)])).toEqual([
      ['North', ['Lille 120', 'Arras 40']], ['South', ['Nice 200']],
    ]);
    expect(o.notes).toEqual(['1 value is below zero and cannot be an area.']);
  });

  it('draws a radar, a shape per player, each measure on its own round scale', () => {
    const o = option(chart({ kind: 'radar', x: 'player', y: ['attack', 'defence', 'endgame', 'speed'], combine: 'mean' }), profiles);
    expect(o.radar.indicator).toEqual([
      { name: 'attack', max: 8, min: 0 }, { name: 'defence', max: 10, min: 0 }, { name: 'endgame', max: 8, min: 0 }, { name: 'speed', max: 8, min: 0 },
    ]);
    expect(o.series[0].data.map((d: { name: string; value: number[] }) => [d.name, d.value])).toEqual([['Anna', [7, 6, 7, 8]], ['Bea', [5, 9, 8, 4]]]);
  });

  it('draws boxes from quartiles, with what lies far out as points', () => {
    expect(quantile([1, 2, 3, 4], 0.5)).toBe(2.5);
    const o = option(chart({ kind: 'boxplot', x: 'group', y: ['rating'] }), ratings);
    expect(o.xAxis.data).toEqual(['Women', 'Men']);
    expect(o.series[0].data).toEqual([[1500, 1550, 1580, 1600, 1600], [1650, 1662.5, 1675, 1687.5, 1700]]);
    expect(o.series[1].data).toEqual([[0, 2400]]);
    expect(o.notes).toEqual(['1 box is drawn from fewer than five values: read it with care.']);
  });

  it('draws flows that add up, leaves out a flow to itself, and draws starts and ends apart when flows come back', () => {
    const o = option(chart({ kind: 'sankey', x: 'from', series: 'to', y: ['players'] }), flows);
    expect(o.series[0].links).toEqual([
      { source: 'Club', target: 'League', value: 110 }, { source: 'Club', target: 'Quit', value: 60 }, { source: 'League', target: 'Pro', value: 20 },
    ]);
    expect(o.notes).toEqual(['1 flow goes from a place to itself, and is left out.']);
    expect(flowLoop([{ source: 'a', target: 'b' }, { source: 'b', target: 'c' }, { source: 'c', target: 'a' }])).toEqual(['a', 'b', 'c', 'a']);
    const back = option(chart({ kind: 'sankey', x: 'from', series: 'to', y: ['n'] }), table('from,to,n\nParis,Lyon,5\nLyon,Paris,3\n'));
    expect(back.notes[0]).toMatch(/come back where they started \(Lyon → Paris → Lyon\)/);
    expect(back.series[0].data).toHaveLength(4);
  });

  it('draws a waterfall: each step from the total before it, and the total from zero', () => {
    const o = option(chart({ kind: 'waterfall', x: 'step', y: ['change'] }), steps);
    expect(o.xAxis.data).toEqual(['Start', 'Joined', 'Left', 'Total']);
    expect(o.series[0].data.map((d: { value: number[] }) => d.value)).toEqual([[0, 0, 100], [1, 100, 135], [2, 135, 85], [3, 0, 85]]);
    expect(option(chart({ kind: 'waterfall', x: 'step', y: ['change'], lang: 'fr' }), steps).xAxis.data.at(-1)).toBe('Total');
  });
});
