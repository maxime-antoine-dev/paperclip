import { describe, expect, it } from 'vitest';
import { drawChart, type ChartTheme } from '../src/chart-option.ts';
import { cleanChart, emptyChart, type Chart } from '../src/charts.ts';
import { readData, type Table } from '../src/data.ts';
import { applyOp, type Op } from '../src/ops.ts';
import { emptyBoard, type Actor, type Board } from '../src/model.ts';
import {
  chartColumns, cleanPublishedTable, describePiece, isAudience, PUBLISH_LIMITS, publishedChart, slugOf, snapshotOf,
} from '../src/publishing.ts';
import { assemblePiece, defaultWriting, type CiteSource } from '../src/writing.ts';

const theme: ChartTheme = {
  palette: ['#0072b2', '#e69f00', '#009e73', '#d55e00', '#cc79a7', '#56b4e9', '#f0e442', '#555555'],
  muted: '#cccccc', sequential: ['#eeeeee', '#0b4f80'], diverging: ['#d55e00', '#f3f3f0', '#0072b2'],
  text: '#1c1d1f', faint: '#93969b', grid: '#e2e2dd', axis: '#e2e2dd', surface: '#ffffff', font: 'sans-serif',
};
const chart = (over: Partial<Chart>): Chart => cleanChart({ ...emptyChart(), ...over });
const rents = readData(
  'city,year,rent,owner,note,secret\nLyon,2020,700,Ann,ok,a\nLyon,2021,720,Ann,ok,b\nParis,2020,1100,Bob,high,c\nParis,2021,1150,Bob,high,d\n',
  'csv',
).table;

describe('what a chart publishes', () => {
  it('names only the columns the kind draws, each once', () => {
    expect(chartColumns(chart({ kind: 'line', x: 'year', y: ['rent'], series: 'city' }), rents)).toEqual(['year', 'rent', 'city']);
    expect(chartColumns(chart({ kind: 'scatter', x: 'year', y: ['rent'], series: 'city', label: 'owner', extra: ['note', 'city'] }), rents))
      .toEqual(['year', 'rent', 'city', 'owner', 'note']);
    // A pie has no series: one left over from another kind is not published.
    expect(chartColumns(chart({ kind: 'pie', x: 'city', y: ['rent', 'year'], series: 'owner' }), rents)).toEqual(['city', 'rent']);
    // A table shows every column it has (after its steps).
    expect(chartColumns(chart({ kind: 'table' }), rents)).toEqual(['city', 'year', 'rent', 'owner', 'note', 'secret']);
  });

  it('keeps only those columns of the table the browser sends, and draws the same chart', () => {
    const c = chart({ kind: 'bar', x: 'city', y: ['rent'], series: 'year' });
    const sent = JSON.parse(JSON.stringify(rents)) as Table;
    const kept = cleanPublishedTable(sent, c);
    expect(kept.columns.map((x) => x.name)).toEqual(['city', 'rent', 'year']);
    expect(kept.rows[0]).toEqual(['Lyon', 700, 2020]);
    expect(JSON.stringify(kept)).not.toContain('Ann');
    expect(drawChart(c, kept, theme)).toEqual(drawChart(c, rents, theme));
  });

  it('refuses a table that is not one, or that says one thing and holds another', () => {
    const c = chart({ kind: 'bar', x: 'city', y: ['rent'] });
    expect(() => cleanPublishedTable(null, c)).toThrow('without its table');
    expect(() => cleanPublishedTable({ columns: [{ name: 'city', type: 'html' }], rows: [] }, c)).toThrow('unknown type');
    expect(() => cleanPublishedTable({ columns: [{ name: 'city', type: 'category' }, { name: 'rent', type: 'number' }], rows: [['Lyon', '700']] }, c))
      .toThrow('something else than numbers');
    expect(() => cleanPublishedTable({ columns: [{ name: 'city', type: 'category' }], rows: [['Lyon', 'extra']] }, c)).toThrow('does not match');
    expect(() => cleanPublishedTable({ columns: [{ name: 'city', type: 'date' }], rows: [['<script>']] }, chart({ kind: 'table' })))
      .toThrow('something else than dates');
    const many = { columns: [{ name: 'city', type: 'category' }], rows: Array.from({ length: PUBLISH_LIMITS.rows + 1 }, () => ['x']) };
    expect(() => cleanPublishedTable(many, c)).toThrow(`${PUBLISH_LIMITS.rows} rows at most`);
    // Long text is cut, not refused.
    const long = cleanPublishedTable({ columns: [{ name: 'city', type: 'text' }], rows: [['y'.repeat(2000)]] }, chart({ kind: 'table' }));
    expect(String(long.rows[0][0])).toHaveLength(PUBLISH_LIMITS.cell);
  });

  it('keeps no steps or read settings: the table is already their result', () => {
    const c = chart({ kind: 'bar', x: 'city', y: ['rent'], read: { path: 'data.items' }, steps: [{ do: 'filter', column: 'secret', op: '=', value: 'a' }] });
    expect(publishedChart(c)).toMatchObject({ read: {}, steps: [], kind: 'bar', x: 'city' });
  });
});

describe('the snapshot', () => {
  const me: Actor = { kind: 'user', id: 'u1', name: 'Me' };
  const run = (b: Board, ...ops: Op[]) => ops.reduce((acc, op, i) => applyOp(acc, op, { at: new Date(Date.UTC(2026, 11, 2, 9, i)).toISOString(), by: me }), b);
  const arendt: CiteSource = {
    id: 'src_a', kind: 'book', title: 'The Human Condition', authors: ['Hannah Arendt'], year: 1958, publishedIn: '', publisher: 'University of Chicago Press',
    doi: '', url: '', pages: '', accessed: '',
  };
  const long = 'People act together, and what they start together outlasts each of them. '.repeat(5);
  const board = (preset: string) => run(
    emptyBoard([{ id: 't-1', title: 'Context' }, { id: 't-2', title: 'Empty' }, { id: 't-3', title: 'Data' }], defaultWriting(preset)),
    { op: 'addCapsule', capsule: { id: 'c-1', title: 'Opening', topic: 't-1', type: 'quote', text: long, sourceId: 'src_a' } },
    { op: 'addCapsule', capsule: { id: 'c-2', title: 'Idea', topic: 't-2', type: 'idea' } },
    { op: 'addCapsule', capsule: { id: 'c-3', title: 'A picture', topic: 't-3', type: 'text', image: 'file:up_1' } },
    { op: 'addCapsule', capsule: { id: 'c-4', title: 'Rents', topic: 't-3', type: 'study', sourceId: 'src_a', chart: chart({ kind: 'bar', x: 'city', y: ['rent'] }) } },
  );

  it('keeps the sections with something to read, each figure as the caller resolved it', () => {
    const piece = assemblePiece(board('essay'), new Map([[arendt.id, arendt]]));
    const seen: string[] = [];
    const snap = snapshotOf(piece, 'Rents in Lyon', (b) => {
      seen.push(b.capsule.id);
      return b.figure?.kind === 'chart'
        ? { kind: 'chart', chart: publishedChart(b.capsule.chart!), table: rents, caption: 'Source: x', still: 'chart-1.png' }
        : { kind: 'image', file: 'img-1.png', alt: b.capsule.title, caption: '' };
    });
    expect(seen).toEqual(['c-3', 'c-4']);
    expect(snap.sections.map((s) => s.heading)).toEqual(['Context', 'Data']);
    expect(snap.sections[0].blocks[0]).toMatchObject({ readOut: false, cite: { note: 1 }, figure: null });
    expect(snap.notes).toEqual(['Hannah Arendt, *The Human Condition*, University of Chicago Press, 1958.']);
    // The first chart's still is the preview, before any picture.
    expect(snap.image).toBe('chart-1.png');
    expect(snap.description.length).toBeLessThanOrEqual(PUBLISH_LIMITS.description);
    expect(snap.description).toMatch(/^People act together, .*them\.…$|^People act together, .*[a-z]…$/);
  });

  it('marks quotes to read out in a script, with its timings and show notes', () => {
    const piece = assemblePiece(board('podcast'), new Map([[arendt.id, arendt]]));
    const snap = snapshotOf(piece, 'Episode', () => null);
    expect(snap.script).toBe(true);
    expect(snap.sections[0].heading).toMatch(/^Context \(\d+(\.\d)? min\)$/);
    expect(snap.sections[0].blocks[0].readOut).toBe(true);
    expect(snap.annex.title).toBe('Show notes');
    expect(snap.image).toBeNull();
  });

  it('describes a piece by its opening words, and names it for its address', () => {
    const piece = assemblePiece(run(emptyBoard([{ id: 't-1', title: 'T' }]), { op: 'addCapsule', capsule: { id: 'c-1', title: 'C', topic: 't-1', text: '**Short** and [linked](https://example.org).' } }), new Map());
    expect(describePiece(piece)).toBe('Short and linked.');
    expect(slugOf('Les loyers à Lyon : 2020–2024 !')).toBe('les-loyers-a-lyon-2020-2024');
    expect(slugOf('???')).toBe('piece');
    expect(slugOf('a'.repeat(59) + ' b')).toBe('a'.repeat(59));
    expect(isAudience('public')).toBe(true);
    expect(isAudience('everyone')).toBe(false);
  });
});
