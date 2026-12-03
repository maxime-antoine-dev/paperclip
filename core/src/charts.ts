// The chart format (lot 8). A chart in paperclip is never a picture: it is a small object on
// a capsule saying how to read its dataset, the steps that shape it, the kind of chart,
// which column plays which role, and how it looks. The graph maker, the AI, imports and,
// later, published pages read and write this format only; `drawChart` (chart-option.ts)
// turns it into what the drawing library expects, so the library can change without
// touching a stored chart. Deterministic, like ops.ts: numbers and dates are written by
// rules here, never by the machine's locale.

import { DATA_LIMITS, type Column, type ColumnType, type Table, type ReadSettings, type Delimiter } from './data.ts';
import { ChartError, cleanSteps, type Step } from './steps.ts';
import { citationMeta, sourceTitle, type SourceFields } from './sources.ts';

export { ChartError };

export type ChartKind = 'line' | 'area' | 'bar' | 'scatter' | 'pie' | 'histogram' | 'heatmap' | 'table' | 'number'
  /** Lot 35. */
  | 'timeline' | 'treemap' | 'radar' | 'boxplot' | 'sankey' | 'waterfall';
/** The roles a column plays in a chart: `end` (lot 35) is when a period of a chronology ends. */
export type ChartRole = 'x' | 'y' | 'series' | 'size' | 'label' | 'end';
export type ChartLang = 'en' | 'fr' | 'de' | 'es' | 'it' | 'nl' | 'pt';
export type Combine = 'sum' | 'mean' | 'count';
export type NumberStyle = 'plain' | 'percent' | 'currency';
export type LegendPlace = 'top' | 'bottom' | 'right' | 'none';
export type ChartSort = 'data' | 'asc' | 'desc';

export type NumberFormat = { style: NumberStyle; decimals: number | null; unit: string; currency: string };

export type Chart = {
  v: 1;
  /** How the file is read, where the guesses were overridden. */
  read: ReadSettings;
  steps: Step[];
  kind: ChartKind;
  /** The x axis; the categories of bars and pies; the columns of a heatmap. '' when unset. */
  x: string;
  /** The values: one column or several. */
  y: string[];
  /** One line, bar or colour per value of this column; the rows of a heatmap. */
  series: string;
  /** The size of a bubble. */
  size: string;
  /** What names a point, on hover; what names an event of a chronology. */
  label: string;
  /**
   * When a period ends, in a chronology (lot 35): a row with it is a period, one without
   * an event. '' when unset, and on every chart saved before lot 35.
   */
  end: string;
  /** More fields shown on hover. */
  extra: string[];
  /** Rows that fall on the same point. */
  combine: Combine;
  stack: boolean;
  horizontal: boolean;
  donut: boolean;
  /** Histogram bins; 0 chooses. */
  bins: number;
  title: string;
  subtitle: string;
  xTitle: string;
  yTitle: string;
  number: NumberFormat;
  yMin: number | null;
  yMax: number | null;
  log: boolean;
  legend: LegendPlace;
  sort: ChartSort;
  /** A colour per series or category: a palette colour (chart-1 to chart-8) or #rrggbb. */
  colors: Record<string, string>;
  /** One series or category in colour, the rest grey. */
  highlight: string;
  lang: ChartLang;
};

export const CHART_KINDS: readonly { id: ChartKind; label: string; good: string }[] = [
  { id: 'line', label: 'Line', good: 'Change over time' },
  { id: 'area', label: 'Area', good: 'A total and its parts over time' },
  { id: 'bar', label: 'Bars', good: 'Comparing amounts; bars suit long labels and rankings' },
  { id: 'scatter', label: 'Scatter', good: 'How two measures relate' },
  { id: 'pie', label: 'Pie', good: 'Parts of a whole' },
  { id: 'histogram', label: 'Histogram', good: 'How values spread' },
  { id: 'heatmap', label: 'Heatmap', good: 'Patterns across two dimensions' },
  { id: 'table', label: 'Table', good: 'Exact values' },
  { id: 'number', label: 'Big number', good: 'One key figure and its change' },
  { id: 'timeline', label: 'Chronology', good: 'Events and periods in time, in lanes' },
  { id: 'treemap', label: 'Treemap', good: 'Parts of a whole, many of them, or in groups' },
  { id: 'radar', label: 'Radar', good: 'Profiles compared across a few measures' },
  { id: 'boxplot', label: 'Box plot', good: 'How values spread, group by group' },
  { id: 'sankey', label: 'Flows', good: 'What goes from where to where, and how much' },
  { id: 'waterfall', label: 'Waterfall', good: 'How steps add up to a total' },
];

export const CHART_LANGS: readonly { id: ChartLang; label: string }[] = [
  { id: 'en', label: 'English (1,234.5)' }, { id: 'fr', label: 'Français (1 234,5)' }, { id: 'de', label: 'Deutsch (1.234,5)' },
  { id: 'es', label: 'Español (1.234,5)' }, { id: 'it', label: 'Italiano (1.234,5)' }, { id: 'nl', label: 'Nederlands (1.234,5)' },
  { id: 'pt', label: 'Português (1.234,5)' },
];

const SOURCE_WORD: Record<ChartLang, string> = { en: 'Source', fr: 'Source', de: 'Quelle', es: 'Fuente', it: 'Fonte', nl: 'Bron', pt: 'Fonte' };

/** "Source: …", in the chart's language. */
export const sourceCaption = (chart: Chart, source: string) => (source ? `${SOURCE_WORD[chart.lang]}: ${source}` : '');

/** A source as a chart caption: its title and citation line. */
export const sourceLabel = (s: (Pick<SourceFields, 'title' | 'url' | 'doi' | 'authors' | 'year' | 'publishedIn' | 'publisher' | 'pages'>) | undefined) =>
  (s ? [sourceTitle(s), citationMeta(s)].filter(Boolean).join(', ') : '');

export const CHART_LIMITS = {
  /** The chart object, as JSON, on a capsule. */
  bytes: 20_000,
  /** Points drawn; past it, a chart samples them and says so. */
  points: 5_000,
  /** Bars, slices or heatmap cells along one axis. */
  categories: 120,
  series: 30,
  colors: 100,
  text: 200,
} as const;

/** The palette colours a chart may name; the values are tokens of the web app. */
export const PALETTE_SIZE = 8;
const COLOR_RE = /^(#[0-9a-f]{6}|chart-[1-8])$/i;

export const KIND_IDS: ReadonlySet<string> = new Set(CHART_KINDS.map((k) => k.id));

export function emptyChart(kind: ChartKind = 'bar'): Chart {
  return {
    v: 1, read: {}, steps: [], kind, x: '', y: [], series: '', size: '', label: '', end: '', extra: [], combine: 'sum', stack: false,
    horizontal: false, donut: false, bins: 0, title: '', subtitle: '', xTitle: '', yTitle: '',
    number: { style: 'plain', decimals: null, unit: '', currency: 'EUR' }, yMin: null, yMax: null, log: false, legend: 'top',
    sort: 'data', colors: {}, highlight: '', lang: 'en',
  };
}

// ---- Checking --------------------------------------------------------------------------------

const isObj = (v: unknown): v is Record<string, unknown> => typeof v === 'object' && v !== null && !Array.isArray(v);
const oneOf = <T extends string>(v: unknown, ids: readonly T[], fallback: T): T => (ids.includes(v as T) ? (v as T) : fallback);
const str = (v: unknown, max: number = CHART_LIMITS.text): string => (typeof v === 'string' ? v.replace(/\s+/g, ' ').trim().slice(0, max) : '');
const colName = (v: unknown): string => str(v, DATA_LIMITS.nameChars + 10);
const num = (v: unknown): number | null => (typeof v === 'number' && Number.isFinite(v) ? v : null);

function cleanRead(v: unknown): ReadSettings {
  if (!isObj(v)) return {};
  const out: ReadSettings = {};
  if ([',', ';', '\t', '|'].includes(v.delimiter as string)) out.delimiter = v.delimiter as Delimiter;
  if (v.decimal === '.' || v.decimal === ',') out.decimal = v.decimal;
  if (typeof v.header === 'boolean') out.header = v.header;
  if (v.dates === 'dmy' || v.dates === 'mdy') out.dates = v.dates;
  if (v.encoding === 'utf-8' || v.encoding === 'windows-1252') out.encoding = v.encoding;
  if (typeof v.path === 'string' && v.path.length <= 300) out.path = v.path;
  return out;
}

/**
 * Checks a chart sent by a person, an import or an AI, and returns it complete: settings
 * left out take their defaults, unknown ones are dropped. Throws ChartError on what cannot
 * be stored (an unknown kind, a broken step, too large).
 */
export function cleanChart(raw: unknown): Chart {
  if (!isObj(raw)) throw new ChartError('A chart must be an object.');
  if (raw.v !== undefined && raw.v !== 1) throw new ChartError('This chart was made by a newer version of paperclip.');
  if (!KIND_IDS.has(raw.kind as string)) throw new ChartError(`Unknown kind of chart "${String(raw.kind)}".`);
  const base = emptyChart(raw.kind as ChartKind);
  const n = isObj(raw.number) ? raw.number : {};
  const decimals = num(n.decimals);
  const colors: Record<string, string> = {};
  if (isObj(raw.colors)) {
    for (const [k, c] of Object.entries(raw.colors).slice(0, CHART_LIMITS.colors)) {
      if (typeof c === 'string' && COLOR_RE.test(c) && k.length <= CHART_LIMITS.text) colors[k] = c.toLowerCase();
    }
  }
  const y = Array.isArray(raw.y) ? [...new Set(raw.y.map(colName).filter(Boolean))].slice(0, CHART_LIMITS.series) : typeof raw.y === 'string' && raw.y ? [colName(raw.y)] : [];
  const chart: Chart = {
    ...base,
    read: cleanRead(raw.read),
    steps: cleanSteps(raw.steps),
    x: colName(raw.x),
    y,
    series: colName(raw.series),
    size: colName(raw.size),
    label: colName(raw.label),
    end: colName(raw.end),
    extra: Array.isArray(raw.extra) ? [...new Set(raw.extra.map(colName).filter(Boolean))].slice(0, 10) : [],
    combine: oneOf(raw.combine, ['sum', 'mean', 'count'] as const, 'sum'),
    stack: raw.stack === true,
    horizontal: raw.horizontal === true,
    donut: raw.donut === true,
    bins: Math.max(0, Math.min(100, Math.round(num(raw.bins) ?? 0))),
    title: str(raw.title),
    subtitle: str(raw.subtitle, 400),
    xTitle: str(raw.xTitle),
    yTitle: str(raw.yTitle),
    number: {
      style: oneOf(n.style, ['plain', 'percent', 'currency'] as const, 'plain'),
      decimals: decimals == null ? null : Math.max(0, Math.min(6, Math.round(decimals))),
      unit: str(n.unit, 20),
      currency: typeof n.currency === 'string' && /^[A-Za-z]{3}$/.test(n.currency) ? n.currency.toUpperCase() : 'EUR',
    },
    yMin: num(raw.yMin),
    yMax: num(raw.yMax),
    log: raw.log === true,
    legend: oneOf(raw.legend, ['top', 'bottom', 'right', 'none'] as const, 'top'),
    sort: oneOf(raw.sort, ['data', 'asc', 'desc'] as const, 'data'),
    colors,
    highlight: str(raw.highlight),
    lang: oneOf(raw.lang, CHART_LANGS.map((l) => l.id), 'en'),
  };
  if (chart.yMin != null && chart.yMax != null && chart.yMin >= chart.yMax) throw new ChartError('The axis must start below where it ends.');
  if (JSON.stringify(chart).length > CHART_LIMITS.bytes) throw new ChartError(`A chart's settings are at most ${CHART_LIMITS.bytes / 1000} KB: remove some steps or colours.`);
  return chart;
}

// ---- Kinds and roles ---------------------------------------------------------------------------

const ofType = (t: Table, ...types: ColumnType[]) => t.columns.filter((c) => types.includes(c.type));

/** Whether the columns allow a kind of chart, and if not, why. */
export function kindFits(kind: ChartKind, table: Table): { ok: true } | { ok: false; reason: string } {
  const numbers = ofType(table, 'number').length;
  const dates = ofType(table, 'date').length;
  const others = table.columns.length - numbers;
  const names = ofType(table, 'category', 'text').length;
  const fail = (reason: string) => ({ ok: false as const, reason });
  switch (kind) {
    case 'line':
    case 'area':
      return numbers >= 1 && (dates >= 1 || numbers >= 2) ? { ok: true } : fail(`${kind === 'line' ? 'A line' : 'An area'} needs a date or number column for the x axis, and a number column for the y axis.`);
    case 'bar': return numbers >= 1 && table.columns.length >= 2 ? { ok: true } : fail('Bars need a number column, and another column to name the bars.');
    case 'scatter': return numbers >= 2 ? { ok: true } : fail('A scatter needs two number columns.');
    case 'pie': return numbers >= 1 && others >= 1 ? { ok: true } : fail('A pie needs a category column and a number column.');
    case 'histogram': return numbers >= 1 ? { ok: true } : fail('A histogram needs a number column.');
    case 'heatmap': return numbers >= 1 && table.columns.length >= 3 ? { ok: true } : fail('A heatmap needs two columns to cross, and a number column.');
    case 'number': return numbers >= 1 ? { ok: true } : fail('A big number needs a number column.');
    // Lot 35.
    case 'timeline': return (dates >= 1 || numbers >= 1) && names >= 1 ? { ok: true } : fail('A chronology needs a date (or year) column, and a text or category column to name what happened.');
    case 'treemap': return numbers >= 1 && names >= 1 ? { ok: true } : fail('A treemap needs a category column and a number column.');
    case 'radar': return numbers >= 3 ? { ok: true } : fail('A radar needs three number columns or more: the measures around it.');
    case 'boxplot': return numbers >= 1 ? { ok: true } : fail('A box plot needs a number column.');
    case 'sankey': return numbers >= 1 && names >= 2 ? { ok: true } : fail('Flows need two category columns, from and to, and a number column for how much.');
    case 'waterfall': return numbers >= 1 && table.columns.length >= 2 ? { ok: true } : fail('A waterfall needs a column naming the steps, and a number column for each change.');
    default: return { ok: true };
  }
}

/** Which column types each role accepts, per kind. */
export function roleTypes(kind: ChartKind, role: ChartRole): ColumnType[] {
  if (role === 'y' || role === 'size') return ['number'];
  if (role === 'end') return ['date', 'number'];
  if (role === 'label') return kind === 'timeline' ? ['text', 'category'] : ['category', 'text', 'date', 'number'];
  if (role === 'series') return kind === 'heatmap' ? ['category', 'text', 'date', 'number'] : ['category', 'text', 'date'];
  switch (kind) {
    case 'line': case 'area': return ['date', 'number'];
    case 'scatter': return ['number'];
    case 'number': return ['date', 'number'];
    case 'timeline': return ['date', 'number'];
    case 'treemap': case 'radar': case 'boxplot': case 'sankey': return ['category', 'text', 'date'];
    default: return ['category', 'text', 'date', 'number'];
  }
}

/** The roles a kind uses: required ones first. */
export function rolesOf(kind: ChartKind): { role: ChartRole | 'extra'; label: string; required: boolean; many?: boolean }[] {
  switch (kind) {
    case 'line': case 'area': return [
      { role: 'x', label: 'X axis', required: true }, { role: 'y', label: 'Y axis', required: true, many: true },
      { role: 'series', label: 'One line per', required: false },
    ];
    case 'bar': return [
      { role: 'x', label: 'Bars', required: true }, { role: 'y', label: 'Length', required: true, many: true },
      { role: 'series', label: 'Grouped by', required: false },
    ];
    case 'scatter': return [
      { role: 'x', label: 'X axis', required: true }, { role: 'y', label: 'Y axis', required: true },
      { role: 'series', label: 'Colour by', required: false }, { role: 'size', label: 'Size by', required: false },
      { role: 'label', label: 'Name of a point', required: false }, { role: 'extra', label: 'Also on hover', required: false, many: true },
    ];
    case 'pie': return [{ role: 'x', label: 'Slices', required: true }, { role: 'y', label: 'Size of a slice', required: true }];
    case 'histogram': return [{ role: 'y', label: 'Values', required: true }];
    case 'heatmap': return [
      { role: 'x', label: 'Columns', required: true }, { role: 'series', label: 'Rows', required: true },
      { role: 'y', label: 'Colour by', required: true },
    ];
    case 'number': return [{ role: 'y', label: 'Value', required: true }, { role: 'x', label: 'Change along', required: false }];
    // Lot 35.
    case 'timeline': return [
      { role: 'x', label: 'When', required: true }, { role: 'label', label: 'What happened', required: true },
      { role: 'end', label: 'Until (a period)', required: false }, { role: 'series', label: 'One lane per', required: false },
      { role: 'extra', label: 'Also on hover', required: false, many: true },
    ];
    case 'treemap': return [
      { role: 'x', label: 'Parts', required: true }, { role: 'y', label: 'Size of a part', required: true },
      { role: 'series', label: 'Grouped in', required: false },
    ];
    case 'radar': return [{ role: 'y', label: 'Measures', required: true, many: true }, { role: 'x', label: 'One shape per', required: false }];
    case 'boxplot': return [{ role: 'y', label: 'Values', required: true }, { role: 'x', label: 'One box per', required: false }];
    case 'sankey': return [
      { role: 'x', label: 'From', required: true }, { role: 'series', label: 'To', required: true },
      { role: 'y', label: 'How much', required: true },
    ];
    case 'waterfall': return [{ role: 'x', label: 'Steps', required: true }, { role: 'y', label: 'Change', required: true }];
    default: return [];
  }
}

/** What stops a chart from being drawn with this table: missing columns, wrong types. */
export function chartProblems(chart: Chart, table: Table): string[] {
  const problems: string[] = [];
  const by = new Map(table.columns.map((c) => [c.name, c]));
  const check = (name: string, role: ChartRole, label: string) => {
    if (!name) return;
    const c = by.get(name);
    if (!c) { problems.push(`There is no column “${name}” any more (${label}).`); return; }
    const ok = roleTypes(chart.kind, role);
    if (!ok.includes(c.type)) problems.push(`“${name}” is ${c.type === 'number' ? 'a number' : `a ${c.type}`} column; ${label} takes ${ok.map((t) => (t === 'number' ? 'numbers' : `${t}s`)).join(' or ')}.`);
  };
  for (const r of rolesOf(chart.kind)) {
    if (r.role === 'extra') { chart.extra.forEach((e) => check(e, 'label', r.label)); continue; }
    if (r.role === 'y') {
      if (!chart.y.length && r.required) problems.push(`Pick a column for ${r.label.toLowerCase()}.`);
      (r.many ? chart.y : chart.y.slice(0, 1)).forEach((y) => check(y, 'y', r.label));
      continue;
    }
    const v = chart[r.role];
    if (!v && r.required) problems.push(`Pick a column for ${r.label.toLowerCase()}.`);
    check(v, r.role, r.label);
  }
  // Lot 35: what a kind needs beyond its columns' types.
  if (chart.kind === 'radar' && chart.y.length > 0 && chart.y.length < 3) problems.push('A radar needs three measures or more: pick more columns for the measures.');
  if (chart.kind === 'sankey' && chart.x && chart.x === chart.series) problems.push('Flows need two different columns: where they come from, and where they go.');
  if (chart.kind === 'timeline' && chart.end && by.get(chart.end) && by.get(chart.x) && by.get(chart.end)!.type !== by.get(chart.x)!.type) {
    problems.push(`“${chart.end}” and “${chart.x}” must both be dates, or both numbers (years).`);
  }
  return problems;
}

/**
 * Roles for a kind: the ones already set that still fit the table, then guesses for the
 * rest. Used when the kind or the data changes.
 */
export function suggestRoles(chart: Chart, table: Table): Chart {
  const fits = (name: string, role: ChartRole) => {
    const c = table.columns.find((x) => x.name === name);
    return Boolean(c && roleTypes(chart.kind, role).includes(c.type));
  };
  // A number column of years (2019, 2020...) is an axis, not a measure.
  const years = (name: string) => {
    const i = table.columns.findIndex((c) => c.name === name);
    return i >= 0 && table.columns[i].type === 'number' && isYearLike(table.rows.map((r) => r[i]).filter((v): v is number => typeof v === 'number'));
  };
  const measureFirst = (name: string) => (years(name) ? 1 : 0);
  const first = (role: ChartRole, not: string[], prefer: ColumnType[] = roleTypes(chart.kind, role), rank: (name: string) => number = () => 0): string => {
    for (const t of prefer) {
      const list = table.columns.filter((x) => x.type === t && !not.includes(x.name));
      if (list.length) return [...list].sort((a, b) => rank(a.name) - rank(b.name))[0].name;
    }
    return '';
  };
  const roles = rolesOf(chart.kind).map((r) => r.role);
  const next: Chart = { ...chart };
  const used: string[] = [];
  const keep = (role: 'x' | 'series' | 'size' | 'label' | 'end', v: string) => (v && roles.includes(role) && fits(v, role) ? v : '');
  next.x = keep('x', chart.x);
  next.y = roles.includes('y') ? chart.y.filter((y) => fits(y, 'y')) : [];
  next.series = keep('series', chart.series);
  next.size = keep('size', chart.size);
  next.label = keep('label', chart.label);
  next.end = keep('end', chart.end);
  next.extra = roles.includes('extra') ? chart.extra.filter((e) => fits(e, 'label')) : [];
  used.push(next.x, ...next.y, next.series);

  if (roles.includes('x') && !next.x && (chart.kind !== 'number')) {
    const prefer: ColumnType[] = chart.kind === 'line' || chart.kind === 'area' || chart.kind === 'timeline' ? ['date', 'number']
      : chart.kind === 'scatter' ? ['number'] : roleTypes(chart.kind, 'x');
    next.x = first('x', used, prefer, (n) => 1 - measureFirst(n));
    used.push(next.x);
  }
  if (roles.includes('y') && !next.y.length) {
    const y = first('y', used, undefined, measureFirst);
    if (y) { next.y = [y]; used.push(y); }
  }
  if (chart.kind === 'heatmap' && !next.series) next.series = first('series', used, ['category', 'text', 'date', 'number']);
  // Long data (the same x on several rows, told apart by a category): one series per category.
  if ((chart.kind === 'line' || chart.kind === 'area' || chart.kind === 'bar') && !next.series && next.x && next.y.length === 1) {
    const xi = table.columns.findIndex((c) => c.name === next.x);
    const xs = new Set(table.rows.map((r) => JSON.stringify(r[xi])));
    if (xs.size < table.rows.length) {
      const cat = table.columns.find((c) => (c.type === 'category' || c.type === 'text') && !used.includes(c.name));
      if (cat) next.series = cat.name;
    }
  }
  if (chart.kind === 'scatter' && !next.label) next.label = first('label', used, ['text', 'category']);
  // Lot 35: what each new kind needs to draw at all.
  if (chart.kind === 'timeline' && !next.label) next.label = first('label', used, ['text', 'category']);
  if (chart.kind === 'sankey' && !next.series) next.series = first('series', [...used, next.x], ['category', 'text']);
  if (chart.kind === 'radar' && next.y.length < 3) {
    const more = table.columns.filter((c) => c.type === 'number' && !next.y.includes(c.name) && !used.includes(c.name)).map((c) => c.name);
    next.y = [...next.y, ...more].slice(0, 8);
  }
  return next;
}

// ---- Numbers and dates, by language ------------------------------------------------------------

const SEPARATORS: Record<ChartLang, { group: string; decimal: string }> = {
  en: { group: ',', decimal: '.' },
  fr: { group: ' ', decimal: ',' },
  de: { group: '.', decimal: ',' },
  es: { group: '.', decimal: ',' },
  it: { group: '.', decimal: ',' },
  nl: { group: '.', decimal: ',' },
  pt: { group: '.', decimal: ',' },
};

const CURRENCY: Record<string, string> = { EUR: '€', USD: '$', GBP: '£', JPY: '¥', CHF: 'CHF', CAD: 'CA$', AUD: 'A$', CNY: 'CN¥', INR: '₹' };

/** Decimals that show a number without noise: at most two from 1 up, enough to see it below 1. */
function autoDecimals(n: number): number {
  const a = Math.abs(n);
  if (Number.isInteger(n)) return 0;
  const max = a >= 1 ? 2 : Math.min(6, Math.ceil(-Math.log10(a)) + 1);
  return (a.toFixed(max).split('.')[1] ?? '').replace(/0+$/, '').length;
}

/** A year (2010) is written without a thousands separator. */
export const isYearLike = (values: readonly number[]) => values.length > 0 && values.every((v) => Number.isInteger(v) && v >= 1000 && v <= 2999);

/**
 * A number the way a language writes it: 1,234.5 in English, 1 234,5 in French, with the
 * chart's style (percent, currency, a unit) and decimals. `plain` skips the style, for axes
 * of counts; `year` skips the thousands separator.
 */
export function formatNumber(n: number, fmt: NumberFormat, lang: ChartLang, opts: { plain?: boolean; year?: boolean } = {}): string {
  if (!Number.isFinite(n)) return '';
  const sep = SEPARATORS[lang] ?? SEPARATORS.en;
  const d = fmt.decimals ?? autoDecimals(n);
  const [int, frac] = Math.abs(n).toFixed(d).split('.');
  const grouped = opts.year ? int : int.replace(/\B(?=(\d{3})+(?!\d))/g, sep.group);
  const body = `${grouped}${frac ? sep.decimal + frac : ''}`;
  const negative = n < 0 && Number(Math.abs(n).toFixed(d)) !== 0;
  const sign = negative ? '−' : '';
  if (opts.plain || fmt.style === 'plain') return `${sign}${body}${fmt.unit && !opts.plain ? ` ${fmt.unit}` : ''}`;
  if (fmt.style === 'percent') return `${sign}${body}${lang === 'en' ? '%' : ' %'}`;
  const symbol = CURRENCY[fmt.currency] ?? fmt.currency;
  return lang === 'en' ? `${sign}${symbol}${body}` : `${sign}${body} ${symbol}`;
}

const MONTHS: Record<ChartLang, string[]> = {
  en: ['Jan', 'Feb', 'Mar', 'Apr', 'May', 'Jun', 'Jul', 'Aug', 'Sep', 'Oct', 'Nov', 'Dec'],
  fr: ['janv.', 'févr.', 'mars', 'avr.', 'mai', 'juin', 'juil.', 'août', 'sept.', 'oct.', 'nov.', 'déc.'],
  de: ['Jan.', 'Feb.', 'März', 'Apr.', 'Mai', 'Juni', 'Juli', 'Aug.', 'Sept.', 'Okt.', 'Nov.', 'Dez.'],
  es: ['ene', 'feb', 'mar', 'abr', 'may', 'jun', 'jul', 'ago', 'sept', 'oct', 'nov', 'dic'],
  it: ['gen', 'feb', 'mar', 'apr', 'mag', 'giu', 'lug', 'ago', 'set', 'ott', 'nov', 'dic'],
  nl: ['jan', 'feb', 'mrt', 'apr', 'mei', 'jun', 'jul', 'aug', 'sep', 'okt', 'nov', 'dec'],
  pt: ['jan', 'fev', 'mar', 'abr', 'mai', 'jun', 'jul', 'ago', 'set', 'out', 'nov', 'dez'],
};

export type DateGrain = 'year' | 'month' | 'day' | 'time';

/** The finest detail a list of ISO dates holds: years (all on 1 January), months (all on the 1st), days, or times. */
export function dateGrain(isos: readonly string[]): DateGrain {
  if (isos.some((d) => d.length > 10 && !/T00:00(:00)?$/.test(d))) return 'time';
  if (isos.every((d) => d.slice(5, 10) === '01-01')) return 'year';
  if (isos.every((d) => d.slice(8, 10) === '01')) return 'month';
  return 'day';
}

/** An ISO date the way a language writes it, to the given grain: 2026, Dec 2026, 2 déc. 2026. */
export function formatDate(iso: string, grain: DateGrain, lang: ChartLang): string {
  const y = iso.slice(0, 4);
  const m = Number(iso.slice(5, 7));
  const d = Number(iso.slice(8, 10));
  const month = (MONTHS[lang] ?? MONTHS.en)[m - 1] ?? '';
  if (grain === 'year' || !m) return y;
  if (grain === 'month') return `${month} ${y}`;
  const day = lang === 'en' ? `${month} ${d}, ${y}` : `${d} ${month} ${y}`;
  return grain === 'time' ? `${day} ${iso.slice(11, 16)}` : day;
}

// ---- Colours -------------------------------------------------------------------------------------

/** "#rrggbb" to red, green, blue (0 to 255). */
export function hexRgb(hex: string): [number, number, number] | null {
  const m = /^#([0-9a-f]{2})([0-9a-f]{2})([0-9a-f]{2})$/i.exec(hex.trim());
  return m ? [parseInt(m[1], 16), parseInt(m[2], 16), parseInt(m[3], 16)] : null;
}

function linear(c: number): number {
  const s = c / 255;
  return s <= 0.04045 ? s / 12.92 : ((s + 0.055) / 1.055) ** 2.4;
}

/** WCAG contrast between two colours, from 1 (none) to 21. */
export function contrast(a: string, b: string): number {
  const lum = (h: string) => {
    const rgb = hexRgb(h);
    if (!rgb) return 0;
    const [r, g, bl] = rgb.map(linear);
    return 0.2126 * r + 0.7152 * g + 0.0722 * bl;
  };
  const [x, y] = [lum(a), lum(b)].sort((p, q) => q - p);
  return (x + 0.05) / (y + 0.05);
}

function lab(hex: string): [number, number, number] {
  const rgb = hexRgb(hex) ?? [0, 0, 0];
  const [r, g, b] = rgb.map(linear);
  const f = (t: number) => (t > 216 / 24389 ? Math.cbrt(t) : (24389 / 27 * t + 16) / 116);
  const x = f((0.4124 * r + 0.3576 * g + 0.1805 * b) / 0.95047);
  const y = f(0.2126 * r + 0.7152 * g + 0.0722 * b);
  const z = f((0.0193 * r + 0.1192 * g + 0.9505 * b) / 1.08883);
  return [116 * y - 16, 500 * (x - y), 200 * (y - z)];
}

/** How different two colours look (CIE76 ΔE): under about 10, side by side they are hard to tell apart. */
export function colorDistance(a: string, b: string): number {
  const [l1, a1, b1] = lab(a);
  const [l2, a2, b2] = lab(b);
  return Math.hypot(l1 - l2, a1 - a2, b1 - b2);
}

/**
 * Warnings about the colours a chart uses: two series too close to tell apart, or a colour
 * that barely shows on the background. `used` maps each name to its resolved colour.
 */
export function colorWarnings(used: readonly { name: string; color: string }[], background: string): string[] {
  const out: string[] = [];
  for (let i = 0; i < used.length && out.length < 5; i++) {
    for (let j = i + 1; j < used.length && out.length < 5; j++) {
      if (colorDistance(used[i].color, used[j].color) < 10) out.push(`“${used[i].name}” and “${used[j].name}” are hard to tell apart.`);
    }
  }
  for (const u of used) if (contrast(u.color, background) < 1.3 && out.length < 8) out.push(`“${u.name}” barely shows on the background.`);
  return out;
}

/**
 * The chart with a column renamed in its roles, so that a rename step keeps what is drawn.
 * Colours and the highlight follow it too when they name y columns.
 */
export function renameColumn(chart: Chart, from: string, to: string): Chart {
  if (!from || !to || from === to) return chart;
  const r = (n: string) => (n === from ? to : n);
  const ofY = chart.y.includes(from);
  const colors: Record<string, string> = {};
  for (const [k, c] of Object.entries(chart.colors)) colors[ofY ? r(k) : k] = c;
  return {
    ...chart,
    x: r(chart.x), y: chart.y.map(r), series: r(chart.series), size: r(chart.size), label: r(chart.label), end: r(chart.end), extra: chart.extra.map(r),
    colors, highlight: ofY ? r(chart.highlight) : chart.highlight,
  };
}

/**
 * The names a person can colour in a chart: its series; the slices of a pie; the bars of a
 * single series, which share one colour until one is set or highlighted (`shared`).
 */
export function colorTargets(chart: Chart, table: Table): { names: string[]; shared: boolean } {
  const idx = (n: string) => (n ? table.columns.findIndex((c: Column) => c.name === n) : -1);
  const distinct = (i: number) => {
    const seen = new Set<string>();
    for (const r of table.rows) {
      const v = r[i];
      if (v != null) seen.add(typeof v === 'number' ? String(v) : v);
      if (seen.size >= CHART_LIMITS.series) break;
    }
    return [...seen];
  };
  if (chart.kind === 'heatmap' || chart.kind === 'table' || chart.kind === 'number' || chart.kind === 'waterfall' || chart.kind === 'boxplot') return { names: [], shared: false };
  if (chart.kind === 'pie') return { names: idx(chart.x) >= 0 ? distinct(idx(chart.x)) : [], shared: false };
  // Lot 35: a radar's shapes, a treemap's groups (or its parts), the places of flows, a chronology's lanes.
  if (chart.kind === 'radar') return { names: idx(chart.x) >= 0 ? distinct(idx(chart.x)) : [], shared: false };
  if (chart.kind === 'treemap') return { names: idx(chart.series) >= 0 ? distinct(idx(chart.series)) : idx(chart.x) >= 0 ? distinct(idx(chart.x)) : [], shared: false };
  if (chart.kind === 'sankey') return { names: [...new Set([...(idx(chart.x) >= 0 ? distinct(idx(chart.x)) : []), ...(idx(chart.series) >= 0 ? distinct(idx(chart.series)) : [])])].slice(0, CHART_LIMITS.series), shared: false };
  if (chart.kind === 'timeline') return { names: idx(chart.series) >= 0 ? distinct(idx(chart.series)) : [], shared: false };
  if (chart.series && idx(chart.series) >= 0) return { names: distinct(idx(chart.series)), shared: false };
  if (chart.kind === 'bar' && chart.y.length === 1 && idx(chart.x) >= 0) return { names: distinct(idx(chart.x)), shared: true };
  return { names: chart.y.filter((y) => idx(y) >= 0), shared: false };
}
