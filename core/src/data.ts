// Reading a dataset (lot 8): a CSV, TSV or JSON file into a table of typed columns. The
// browser, the API and a published page must read the same numbers from the same file, so
// nothing here depends on the machine's locale: the separator, the decimal mark, the
// header row, the encoding and each column's type are guessed from the file itself, shown,
// and can be set by hand (`ReadSettings`).

export type ColumnType = 'number' | 'date' | 'category' | 'text';

export const COLUMN_TYPES: readonly { id: ColumnType; label: string }[] = [
  { id: 'number', label: 'Number' },
  { id: 'date', label: 'Date' },
  { id: 'category', label: 'Category' },
  { id: 'text', label: 'Text' },
];

/** A number, a date as ISO text (2026-12-02, or with a time), other text, or empty. */
export type Cell = string | number | null;
export type Column = { name: string; type: ColumnType };
export type Table = { columns: Column[]; rows: Cell[][] };

export type Delimiter = ',' | ';' | '\t' | '|';
export type DecimalMark = '.' | ',';
/** How a date like 02/12/2026 reads: day first (Europe) or month first (US). */
export type DateOrder = 'dmy' | 'mdy';
export type Encoding = 'utf-8' | 'windows-1252';

/** What a person set by hand; anything left out is guessed. */
export type ReadSettings = {
  delimiter?: Delimiter;
  decimal?: DecimalMark;
  header?: boolean;
  dates?: DateOrder;
  encoding?: Encoding;
  /** In a JSON file holding several lists, the one to read, as a dotted path ('' is the top). */
  path?: string;
};

export type DataFormat = 'csv' | 'json';

export type ReadResult = {
  table: Table;
  /** The settings used: the guesses, with what was set on top. */
  used: { delimiter: Delimiter; decimal: DecimalMark; header: boolean; dates: DateOrder; encoding: Encoding; path: string };
  /** In a JSON file, the lists it holds, to pick from. */
  lists: string[];
  /** What the person should know: cells that were not numbers, rows cut... */
  notes: string[];
  truncated: boolean;
};

export const DATA_LIMITS = {
  rows: 50_000,
  columns: 100,
  cellChars: 2000,
  nameChars: 120,
} as const;

/** Something in the file that cannot be read; the message is for the person. */
export class DataError extends Error {
  readonly userFacing = true;
}

const DELIMITERS: readonly Delimiter[] = [',', ';', '\t', '|'];

/** The format of a document, from its type or name; null when it is not data. */
export function dataFormatOf(mime: string, fileName = ''): DataFormat | null {
  const m = mime.toLowerCase();
  if (m === 'application/json' || /\.json$/i.test(fileName)) return 'json';
  if (m === 'text/csv' || m === 'text/tab-separated-values' || /\.(csv|tsv)$/i.test(fileName)) return 'csv';
  return null;
}

// ---- Text ------------------------------------------------------------------------------

/** The text of a file: UTF-8 (with or without a BOM), UTF-16 with a BOM, or else Windows-1252. */
export function decodeText(bytes: Uint8Array, encoding?: Encoding): { text: string; encoding: Encoding } {
  if (encoding === 'windows-1252') return { text: new TextDecoder('windows-1252').decode(bytes), encoding };
  if (bytes[0] === 0xff && bytes[1] === 0xfe) return { text: new TextDecoder('utf-16le').decode(bytes.subarray(2)), encoding: 'utf-8' };
  if (bytes[0] === 0xfe && bytes[1] === 0xff) return { text: new TextDecoder('utf-16be').decode(bytes.subarray(2)), encoding: 'utf-8' };
  const body = bytes[0] === 0xef && bytes[1] === 0xbb && bytes[2] === 0xbf ? bytes.subarray(3) : bytes;
  if (encoding === 'utf-8') return { text: new TextDecoder('utf-8').decode(body), encoding };
  try {
    return { text: new TextDecoder('utf-8', { fatal: true }).decode(body), encoding: 'utf-8' };
  } catch {
    // Not valid UTF-8: most likely an export from Excel on Windows.
    return { text: new TextDecoder('windows-1252').decode(body), encoding: 'windows-1252' };
  }
}

// ---- Numbers and dates ---------------------------------------------------------------------

/** Written in a cell for "no value". */
const MISSING = new Set(['', 'na', 'n/a', 'n.a.', 'nan', 'null', 'none', '-', '–', '—', '..', '...', '…', ':', 'x', '?', '#n/a']);

export function isMissing(s: string): boolean {
  return MISSING.has(s.trim().toLowerCase());
}

const SPACES = /[\s    ]/g;

/**
 * A number written the way people write them: 1234.5, 1,234.5, 1 234,5, 1.234,5, -12 %,
 * (12), € 3, 3 €. The decimal mark decides between 1,234 (a thousand) and 1,5 (one and a
 * half). Null when the text is not a number.
 */
export function parseNumber(raw: string, decimal: DecimalMark = '.'): number | null {
  let s = raw.trim();
  if (!s) return null;
  let negative = false;
  if (/^\(.*\)$/.test(s)) { negative = true; s = s.slice(1, -1); }
  s = s.replace(/[−‒–]/g, '-').replace(/^[€$£¥]|[€$£¥%‰]$/g, '').replace(/^[€$£¥]|[€$£¥%‰]$/g, '');
  s = s.replace(SPACES, '');
  if (!s) return null;
  if (decimal === ',') {
    if (/^[-+]?\d{1,3}(\.\d{3})+(,\d+)?$/.test(s)) s = s.replace(/\./g, '');
    else if (!/^[-+]?(\d+(,\d*)?|,\d+)([eE][-+]?\d+)?$/.test(s)) return null;
    s = s.replace(',', '.');
  } else {
    if (/^[-+]?\d{1,3}(,\d{3})+(\.\d+)?$/.test(s)) s = s.replace(/,/g, '');
    else if (!/^[-+]?(\d+(\.\d*)?|\.\d+)([eE][-+]?\d+)?$/.test(s)) return null;
  }
  const n = Number(s);
  if (!Number.isFinite(n)) return null;
  return negative ? -n : n;
}

const pad = (n: number, w = 2) => String(n).padStart(w, '0');

/** 50000 as 50,000, the same everywhere: for messages, not for charts (see charts.ts). */
export const groupDigits = (n: number) => String(n).replace(/\B(?=(\d{3})+(?!\d))/g, ',');

function daysIn(y: number, m: number): number {
  return m === 2 ? (y % 4 === 0 && (y % 100 !== 0 || y % 400 === 0) ? 29 : 28) : [4, 6, 9, 11].includes(m) ? 30 : 31;
}

function isoDate(y: number, m: number, d: number, time = ''): string | null {
  if (y < 1 || y > 9999 || m < 1 || m > 12 || d < 1 || d > daysIn(y, m)) return null;
  return `${pad(y, 4)}-${pad(m)}-${pad(d)}${time}`;
}

/**
 * A date as ISO text (2026-12-02, or 2026-12-02T14:30), from 2026-12-02, 2026-12,
 * 2026/12/02, 02/12/2026 or 12/02/2026 (by `order`), with a time or not. A month alone is
 * its first day. Null when the text is not a date. A year alone stays a number.
 */
export function parseDate(raw: string, order: DateOrder = 'dmy'): string | null {
  const s = raw.trim();
  let m = /^(\d{4})[-/.](\d{1,2})(?:[-/.](\d{1,2}))?(?:[T ](\d{1,2}):(\d{2})(?::(\d{2}))?(?:\.\d+)?(Z|[+-]\d{2}:?\d{2})?)?$/.exec(s);
  if (m) {
    const time = m[4] ? `T${pad(Number(m[4]))}:${m[5]}${m[6] ? `:${m[6]}` : ''}` : '';
    if (m[4] && (Number(m[4]) > 23)) return null;
    return isoDate(Number(m[1]), Number(m[2]), m[3] ? Number(m[3]) : 1, time);
  }
  m = /^(\d{1,2})[-/.](\d{1,2})[-/.](\d{2}|\d{4})(?:[ T](\d{1,2}):(\d{2})(?::(\d{2}))?)?$/.exec(s);
  if (m) {
    let y = Number(m[3]);
    if (m[3].length === 2) y += y < 50 ? 2000 : 1900;
    const [d, mo] = order === 'dmy' ? [Number(m[1]), Number(m[2])] : [Number(m[2]), Number(m[1])];
    const time = m[4] ? `T${pad(Number(m[4]))}:${m[5]}${m[6] ? `:${m[6]}` : ''}` : '';
    if (m[4] && Number(m[4]) > 23) return null;
    return isoDate(y, mo, d, time);
  }
  return null;
}

/** A date's time in milliseconds (UTC), for drawing on a time axis. */
export function dateMs(iso: string): number {
  const m = /^(\d{4})-(\d{2})-(\d{2})(?:T(\d{2}):(\d{2})(?::(\d{2}))?)?/.exec(iso);
  if (!m) return NaN;
  return Date.UTC(Number(m[1]), Number(m[2]) - 1, Number(m[3]), Number(m[4] ?? 0), Number(m[5] ?? 0), Number(m[6] ?? 0));
}

/** A cell as text, the same everywhere (no locale): numbers in plain digits. */
export function cellText(c: Cell): string {
  return c == null ? '' : typeof c === 'number' ? String(c) : c;
}

// ---- Types --------------------------------------------------------------------------------

/** A cell read into a column of `type`: null when it does not fit. */
export function typeCell(c: Cell, type: ColumnType, decimal: DecimalMark = '.', dates: DateOrder = 'dmy'): Cell {
  if (c == null) return null;
  if (type === 'number') {
    if (typeof c === 'number') return c;
    return isMissing(c) ? null : parseNumber(c, decimal);
  }
  if (type === 'date') {
    if (typeof c === 'number') return Number.isInteger(c) && c >= 1000 && c <= 9999 ? `${c}-01-01` : null;
    return isMissing(c) ? null : parseDate(c, dates);
  }
  const s = cellText(c).trim();
  return s && !isMissing(s) ? s.slice(0, DATA_LIMITS.cellChars) : null;
}

/**
 * The type of a column from its cells: a number or a date when at least nine in ten of its
 * values read as one (the others become empty, and a note says so), a category when its
 * values repeat, text otherwise.
 */
export function guessType(cells: readonly Cell[], decimal: DecimalMark = '.', dates: DateOrder = 'dmy'): ColumnType {
  const values = cells.filter((c): c is string | number => c != null && !(typeof c === 'string' && isMissing(c)));
  if (!values.length) return 'text';
  const numbers = values.filter((c) => typeof c === 'number' || parseNumber(c, decimal) != null).length;
  if (numbers / values.length >= 0.9) return 'number';
  const dated = values.filter((c) => typeof c === 'string' && parseDate(c, dates) != null).length;
  if (dated / values.length >= 0.9) return 'date';
  const distinct = new Set(values.map(cellText)).size;
  return distinct <= Math.max(30, values.length / 2) && values.every((v) => cellText(v).length <= 80) ? 'category' : 'text';
}

/** A table of raw cells typed column by column: guessed, or as given in `types`. */
export function typeTable(
  names: readonly string[],
  raw: readonly Cell[][],
  opts: { decimal: DecimalMark; dates: DateOrder; types?: Readonly<Record<string, ColumnType>> },
): { table: Table; notes: string[] } {
  const notes: string[] = [];
  const columns: Column[] = names.map((name, i) => ({
    name,
    type: opts.types?.[name] ?? guessType(raw.map((r) => r[i] ?? null), opts.decimal, opts.dates),
  }));
  const rows = raw.map((r) => columns.map((c, i) => typeCell(r[i] ?? null, c.type, opts.decimal, opts.dates)));
  columns.forEach((c, i) => {
    if (c.type !== 'number' && c.type !== 'date') return;
    const lost = raw.filter((r, j) => r[i] != null && !(typeof r[i] === 'string' && isMissing(r[i] as string)) && rows[j][i] == null).length;
    if (lost) notes.push(`${lost} cell${lost > 1 ? 's' : ''} in “${c.name}” ${lost > 1 ? 'are' : 'is'} not ${c.type === 'number' ? 'a number' : 'a date'}, and ${lost > 1 ? 'are' : 'is'} left empty.`);
  });
  return { table: { columns, rows }, notes };
}

/** Column names that are unique and not empty: "Column 3", "Value (2)". */
/** A column name as paperclip keeps it: one line, no spaces at the ends, not too long. */
export const cleanName = (raw: string): string => raw.replace(/\s+/g, ' ').trim().slice(0, DATA_LIMITS.nameChars);

export function uniqueNames(names: readonly string[]): string[] {
  const seen = new Set<string>();
  return names.map((raw, i) => {
    const base = cleanName(raw) || `Column ${i + 1}`;
    let name = base;
    for (let n = 2; seen.has(name); n++) name = `${base} (${n})`;
    seen.add(name);
    return name;
  });
}

// ---- CSV ------------------------------------------------------------------------------------

/** The rows of a delimited text, with quotes ("a ""quoted"" word") and line breaks inside them. */
export function parseDelimited(text: string, delimiter: Delimiter, maxRows = Infinity): string[][] {
  const rows: string[][] = [];
  let row: string[] = [];
  let field = '';
  let quoted = false;
  let i = 0;
  const n = text.length;
  while (i < n) {
    const ch = text[i];
    if (quoted) {
      if (ch === '"') {
        if (text[i + 1] === '"') { field += '"'; i += 2; continue; }
        quoted = false; i += 1; continue;
      }
      field += ch; i += 1; continue;
    }
    if (ch === '"' && field.trim() === '') { quoted = true; field = ''; i += 1; continue; }
    if (ch === delimiter) { row.push(field); field = ''; i += 1; continue; }
    if (ch === '\n' || ch === '\r') {
      row.push(field); field = '';
      if (row.length > 1 || row[0] !== '') rows.push(row);
      row = [];
      if (rows.length >= maxRows) return rows;
      i += ch === '\r' && text[i + 1] === '\n' ? 2 : 1;
      continue;
    }
    field += ch; i += 1;
  }
  row.push(field);
  if (row.length > 1 || row[0] !== '') rows.push(row);
  return rows;
}

/** The separator whose fields line up best over the first lines. */
export function guessDelimiter(text: string): Delimiter {
  const head = text.slice(0, 64_000);
  let best: Delimiter = ',';
  let bestScore = 0;
  for (const d of DELIMITERS) {
    const rows = parseDelimited(head, d, 40).slice(0, 40);
    if (rows.length > 1 && head.length === 64_000) rows.pop(); // the last line may be cut
    const counts = rows.map((r) => r.length);
    const tally = new Map<number, number>();
    for (const c of counts) tally.set(c, (tally.get(c) ?? 0) + 1);
    let mode = 1;
    let modeCount = 0;
    for (const [c, k] of tally) if (k > modeCount || (k === modeCount && c > mode)) { mode = c; modeCount = k; }
    if (mode < 2) continue;
    // Lines that agree, weighted a little by how many fields they make.
    const score = (modeCount / Math.max(1, counts.length)) * 100 + Math.min(mode, 20);
    if (score > bestScore) { best = d; bestScore = score; }
  }
  return best;
}

/** Comma or point, from how the numbers in the cells are written. */
export function guessDecimal(cells: readonly string[], delimiter: Delimiter): DecimalMark {
  let comma = 0;
  let point = 0;
  for (const raw of cells) {
    const s = raw.replace(SPACES, '').replace(/[€$£¥%]/g, '');
    if (/^[-+]?\d{1,3}(\.\d{3})+,\d+$/.test(s) || /^[-+]?\d+,\d{1,2}$/.test(s) || /^[-+]?\d+,\d{4,}$/.test(s)) comma += 1;
    else if (/^[-+]?\d{1,3}(,\d{3})+\.\d+$/.test(s) || /^[-+]?\d*\.\d+$/.test(s) && !/^[-+]?\d{1,3}(\.\d{3})+$/.test(s)) point += 1;
  }
  // With commas between fields, a decimal comma needs quotes around every number: rare.
  if (delimiter === ',') return comma > 0 && comma > point * 3 ? ',' : '.';
  return comma > point ? ',' : '.';
}

/** Day or month first, from dates whose first or second part is over 12. */
export function guessDateOrder(cells: readonly string[]): DateOrder {
  let dmy = 0;
  let mdy = 0;
  for (const s of cells) {
    const m = /^(\d{1,2})[-/.](\d{1,2})[-/.]\d{2,4}/.exec(s.trim());
    if (!m) continue;
    if (Number(m[1]) > 12) dmy += 1;
    else if (Number(m[2]) > 12) mdy += 1;
  }
  return mdy > dmy ? 'mdy' : 'dmy';
}

/**
 * Whether the first row names the columns. It does, unless it reads exactly like the rows
 * under it (numbers over numbers, dates over dates). Years in a row (2010, 2011...) above
 * numbers are names: tables with one column per year are common.
 */
export function guessHeader(rows: readonly (readonly Cell[])[], decimal: DecimalMark, dates: DateOrder): boolean {
  if (rows.length < 2) return rows.length === 1 && rows[0].some((c) => typeof c === 'string' && parseNumber(c, decimal) == null);
  const first = rows[0];
  const rest = rows.slice(1, 200);
  let typed = 0;
  let same = true;
  first.forEach((c, i) => {
    const below = guessType(rest.map((r) => r[i] ?? null), decimal, dates);
    if (below !== 'number' && below !== 'date') return;
    typed += 1;
    if (typeCell(c, below, decimal, dates) == null) same = false;
  });
  if (!typed || !same) return true;
  const nums = first.map((c) => (typeof c === 'number' ? c : typeof c === 'string' ? parseNumber(c, decimal) : null)).filter((n): n is number => n != null);
  const years = nums.length >= 2 && nums.every((n, i) => Number.isInteger(n) && n >= 1800 && n <= 2200 && (i === 0 || n > nums[i - 1]));
  return years;
}

// ---- JSON -----------------------------------------------------------------------------------

const isObj = (v: unknown): v is Record<string, unknown> => typeof v === 'object' && v !== null && !Array.isArray(v);

/** The lists of rows a JSON value holds, by path: lists of objects or of lists, and objects of lists. */
export function jsonLists(value: unknown, path = '', depth = 0, out: string[] = []): string[] {
  if (out.length >= 50 || depth > 5) return out;
  if (Array.isArray(value)) {
    if (value.length && value.some((v) => isObj(v) || Array.isArray(v))) out.push(path);
    return out;
  }
  if (!isObj(value)) return out;
  if (isColumnsRows(value) || isObjectOfLists(value)) { out.push(path); return out; }
  for (const [k, v] of Object.entries(value)) jsonLists(v, path ? `${path}.${k}` : k, depth + 1, out);
  return out;
}

function isColumnsRows(v: Record<string, unknown>): boolean {
  const cols = v.columns ?? v.fields ?? v.header;
  const rows = v.rows ?? v.data ?? v.values;
  return Array.isArray(cols) && Array.isArray(rows) && rows.every((r) => Array.isArray(r));
}

function isObjectOfLists(v: Record<string, unknown>): boolean {
  const lists = Object.values(v);
  if (lists.length < 1 || !lists.every((l) => Array.isArray(l))) return false;
  const n = (lists[0] as unknown[]).length;
  return n > 0 && lists.every((l) => (l as unknown[]).length === n && (l as unknown[]).every((c) => !isObj(c) && !Array.isArray(c)));
}

function at(value: unknown, path: string): unknown {
  if (!path) return value;
  let v = value;
  for (const k of path.split('.')) v = isObj(v) ? v[k] : Array.isArray(v) && /^\d+$/.test(k) ? v[Number(k)] : undefined;
  return v;
}

function scalar(v: unknown): Cell {
  if (v == null) return null;
  if (typeof v === 'number') return Number.isFinite(v) ? v : null;
  if (typeof v === 'string') return v.slice(0, DATA_LIMITS.cellChars);
  if (typeof v === 'boolean') return v ? 'true' : 'false';
  return JSON.stringify(v).slice(0, DATA_LIMITS.cellChars);
}

function flatten(v: Record<string, unknown>, prefix: string, out: Record<string, Cell>, depth: number) {
  for (const [k, x] of Object.entries(v)) {
    const key = prefix ? `${prefix}.${k}` : k;
    if (isObj(x) && depth < 4) flatten(x, key, out, depth + 1);
    else out[key] = scalar(x);
  }
}

/** A JSON list as names and raw rows; `header` says whether a list of lists starts with names. */
function jsonRows(value: unknown, header: boolean | undefined, decimal: DecimalMark, dates: DateOrder): { names: string[]; rows: Cell[][]; header: boolean } {
  if (isObj(value) && isColumnsRows(value)) {
    const cols = (value.columns ?? value.fields ?? value.header) as unknown[];
    const names = cols.map((c, i) => (isObj(c) ? String(c.name ?? c.id ?? c.label ?? `Column ${i + 1}`) : String(c ?? '')));
    const rows = (value.rows ?? value.data ?? value.values) as unknown[][];
    return { names, rows: rows.map((r) => r.map(scalar)), header: true };
  }
  if (isObj(value) && isObjectOfLists(value)) {
    const names = Object.keys(value);
    const lists = Object.values(value) as unknown[][];
    return { names, rows: lists[0].map((_, i) => lists.map((l) => scalar(l[i]))), header: true };
  }
  if (!Array.isArray(value)) throw new DataError('This JSON holds no list of rows.');
  if (value.some(isObj)) {
    const names: string[] = [];
    const seen = new Set<string>();
    const flat = value.filter(isObj).map((o) => {
      const f: Record<string, Cell> = {};
      flatten(o, '', f, 0);
      for (const k of Object.keys(f)) if (!seen.has(k)) { seen.add(k); names.push(k); }
      return f;
    });
    return { names, rows: flat.map((f) => names.map((k) => f[k] ?? null)), header: true };
  }
  const lists = value.filter((r): r is unknown[] => Array.isArray(r)).map((r) => r.map(scalar));
  if (!lists.length) throw new DataError('This JSON list holds no rows.');
  const h = header ?? guessHeader(lists, decimal, dates);
  let width = 0;
  for (const r of lists) width = Math.max(width, r.length);
  return h
    ? { names: Array.from({ length: width }, (_, i) => cellText(lists[0][i] ?? null)), rows: lists.slice(1), header: true }
    : { names: Array.from({ length: width }, (_, i) => `Column ${i + 1}`), rows: lists, header: false };
}

// ---- Reading ----------------------------------------------------------------------------------

/**
 * Reads a dataset: the file's bytes (or its text) into a typed table, with the settings it
 * used and notes for the person. Throws DataError when nothing can be read.
 */
export function readData(input: Uint8Array | string, format: DataFormat, settings: ReadSettings = {}, types?: Readonly<Record<string, ColumnType>>): ReadResult {
  const { text, encoding } = typeof input === 'string' ? { text: input, encoding: 'utf-8' as Encoding } : decodeText(input, settings.encoding);
  const notes: string[] = [];
  let names: string[];
  let raw: Cell[][];
  let used: ReadResult['used'];
  let lists: string[] = [];

  if (format === 'json') {
    let value: unknown;
    try {
      value = JSON.parse(text.replace(/^﻿/, ''));
    } catch {
      throw new DataError('This file is not valid JSON.');
    }
    lists = jsonLists(value);
    const path = settings.path !== undefined && lists.includes(settings.path) ? settings.path : lists[0];
    if (path === undefined) throw new DataError('This JSON holds no list of rows to draw from.');
    const target = at(value, path);
    // Numbers written as text in JSON ("1,5") follow the same decimal guess as a CSV.
    const strings = Array.isArray(target) ? target.slice(0, 500).flatMap((r) => (isObj(r) ? Object.values(r) : Array.isArray(r) ? r : [])).filter((c): c is string => typeof c === 'string') : [];
    const decimal = settings.decimal ?? guessDecimal(strings, ';');
    const dates = settings.dates ?? guessDateOrder(strings);
    const read = jsonRows(target, settings.header, decimal, dates);
    names = read.names;
    raw = read.rows;
    used = { delimiter: ',', decimal, header: read.header, dates, encoding, path };
    if (lists.length > 1) notes.push(`This file holds ${lists.length} lists; “${path || 'the top one'}” is shown.`);
  } else {
    const delimiter = settings.delimiter ?? guessDelimiter(text);
    const rows = parseDelimited(text, delimiter, DATA_LIMITS.rows + 2).map((r) => r.map((c) => c.slice(0, DATA_LIMITS.cellChars)));
    if (!rows.length) throw new DataError('This file is empty.');
    const sample = rows.slice(0, 500).flat();
    const decimal = settings.decimal ?? guessDecimal(sample, delimiter);
    const dates = settings.dates ?? guessDateOrder(sample);
    const header = settings.header ?? guessHeader(rows, decimal, dates);
    let width = 0;
    for (const r of rows.slice(0, 1000)) width = Math.max(width, r.length);
    names = header ? rows[0] : Array.from({ length: width }, (_, i) => `Column ${i + 1}`);
    raw = (header ? rows.slice(1) : rows).map((r) => r.map((c) => c.trim()));
    used = { delimiter, decimal, header, dates, encoding, path: '' };
    const ragged = raw.filter((r) => r.length > names.length).length;
    if (ragged) notes.push(`${ragged} row${ragged > 1 ? 's have' : ' has'} more cells than there are columns: the extra cells are left out. Check the separator.`);
  }

  let truncated = false;
  if (raw.length > DATA_LIMITS.rows) {
    truncated = true;
    notes.push(`Only the first ${groupDigits(DATA_LIMITS.rows)} rows are read.`);
    raw = raw.slice(0, DATA_LIMITS.rows);
  }
  if (names.length > DATA_LIMITS.columns) {
    notes.push(`Only the first ${DATA_LIMITS.columns} columns are read.`);
    names = names.slice(0, DATA_LIMITS.columns);
  }
  const unique = uniqueNames(names);
  const typed = typeTable(unique, raw.map((r) => r.slice(0, unique.length)), { decimal: used.decimal, dates: used.dates, types });
  if (!typed.table.rows.length) notes.push('The file has no rows under its column names.');
  return { table: typed.table, used, lists, notes: [...notes, ...typed.notes], truncated };
}

/** A table as CSV (comma, point, quotes where needed), for downloading the data behind a chart. */
export function tableToCsv(table: Table): string {
  const q = (s: string) => (/[",\r\n]/.test(s) ? `"${s.replace(/"/g, '""')}"` : s);
  return [table.columns.map((c) => q(c.name)), ...table.rows.map((r) => r.map((c) => q(cellText(c))))].map((r) => r.join(',')).join('\r\n');
}

/** What an AI is told about a table: its columns, their ranges, and a few rows. Never the whole file. */
export type DataSummary = {
  rows: number;
  columns: { name: string; type: ColumnType; empty: number; distinct: number; min?: Cell; max?: Cell; examples: Cell[] }[];
  sample: Cell[][];
};

/** Long text cut short for a summary: an AI needs to see what a column holds, not whole paragraphs. */
const SUMMARY_TEXT = 100;
const clip = (c: Cell): Cell => (typeof c === 'string' && c.length > SUMMARY_TEXT ? `${c.slice(0, SUMMARY_TEXT)}…` : c);

export function summarizeTable(table: Table, sampleRows = 15): DataSummary {
  return {
    rows: table.rows.length,
    columns: table.columns.map((c, i) => {
      const values = table.rows.map((r) => r[i]).filter((v): v is string | number => v != null);
      const distinct = [...new Set(values.map(cellText))];
      const base = { name: c.name, type: c.type, empty: table.rows.length - values.length, distinct: distinct.length, examples: distinct.slice(0, 8).map(clip) };
      if (c.type === 'number') {
        const nums = values as number[];
        if (!nums.length) return base;
        let min = nums[0];
        let max = nums[0];
        for (const n of nums) { if (n < min) min = n; if (n > max) max = n; }
        return { ...base, min, max };
      }
      if (c.type === 'date') {
        // ISO dates sort as text, by code unit: no locale involved.
        const sorted = (values as string[]).slice().sort();
        return sorted.length ? { ...base, min: sorted[0], max: sorted[sorted.length - 1] } : base;
      }
      return base;
    }),
    sample: table.rows.slice(0, sampleRows).map((r) => r.map(clip)),
  };
}
