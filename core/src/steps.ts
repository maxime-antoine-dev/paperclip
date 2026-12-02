// Shaping a dataset before it is drawn (lot 8): an ordered list of steps run on the table
// read from the file, which itself is never changed. The steps are stored with the chart
// and run again every time, so any step can be removed and the raw data is one click
// away. A step that names a column the data no longer has is skipped and reported, so a
// chart survives a new version of its file. Deterministic: no locale, no clock.

import { cellText, cleanName, guessType, typeCell, DATA_LIMITS, type Cell, type Column, type ColumnType, type DateOrder, type DecimalMark, type Table } from './data.ts';

export type FilterOp = '=' | '!=' | '>' | '>=' | '<' | '<=' | 'contains' | 'empty' | 'notEmpty';
export type Aggregate = 'sum' | 'mean' | 'median' | 'count' | 'min' | 'max';

export type Step =
  | { do: 'hide'; columns: string[] }
  | { do: 'rename'; from: string; to: string }
  | { do: 'type'; column: string; type: ColumnType }
  | { do: 'filter'; column: string; op: FilterOp; value: string }
  | { do: 'sort'; column: string; desc: boolean }
  | { do: 'top'; n: number }
  | { do: 'replace'; column: string; from: string; to: string }
  | { do: 'group'; by: string[]; values: { column: string; fn: Aggregate }[] }
  | { do: 'longer'; keep: string[]; names: string; values: string }
  | { do: 'wider'; names: string; values: string }
  | { do: 'compute'; name: string; formula: string };

export type StepName = Step['do'];

export const STEP_LABELS: Record<StepName, string> = {
  hide: 'Hide columns',
  rename: 'Rename a column',
  type: 'Change a column’s type',
  filter: 'Filter rows',
  sort: 'Sort',
  top: 'Keep the first rows',
  replace: 'Replace a value',
  group: 'Group and summarise',
  longer: 'Columns to rows (wide to long)',
  wider: 'Rows to columns (long to wide)',
  compute: 'Computed column',
};

export const FILTER_OPS: readonly { id: FilterOp; label: string }[] = [
  { id: '=', label: 'is' }, { id: '!=', label: 'is not' }, { id: '>', label: 'is over' }, { id: '>=', label: 'is at least' },
  { id: '<', label: 'is under' }, { id: '<=', label: 'is at most' }, { id: 'contains', label: 'contains' },
  { id: 'empty', label: 'is empty' }, { id: 'notEmpty', label: 'is not empty' },
];

export const AGGREGATES: readonly { id: Aggregate; label: string }[] = [
  { id: 'sum', label: 'Sum' }, { id: 'mean', label: 'Mean' }, { id: 'median', label: 'Median' },
  { id: 'count', label: 'Count' }, { id: 'min', label: 'Minimum' }, { id: 'max', label: 'Maximum' },
];

export const MAX_STEPS = 40;

/** A step or a chart that cannot be stored; the message is for the person. */
export class ChartError extends Error {
  readonly userFacing = true;
}

const isObj = (v: unknown): v is Record<string, unknown> => typeof v === 'object' && v !== null && !Array.isArray(v);

function name(v: unknown, what: string): string {
  if (typeof v !== 'string' || !v.trim() || v.length > DATA_LIMITS.nameChars + 10) throw new ChartError(`${what} needs a column name.`);
  return v.trim();
}

function names(v: unknown, what: string, min = 1): string[] {
  if (!Array.isArray(v)) throw new ChartError(`${what} needs a list of column names.`);
  const out = [...new Set(v.map((x) => name(x, what)))];
  if (out.length < min || out.length > DATA_LIMITS.columns) throw new ChartError(`${what} needs between ${min} and ${DATA_LIMITS.columns} columns.`);
  return out;
}

function text(v: unknown, max = 200): string {
  if (v == null) return '';
  if (typeof v === 'number') return String(v);
  if (typeof v !== 'string') throw new ChartError('A value must be text.');
  return v.slice(0, max);
}

/** Checks a step sent by a person or an AI, and returns it complete. */
export function cleanStep(raw: unknown): Step {
  if (!isObj(raw)) throw new ChartError('A step must be an object.');
  switch (raw.do) {
    case 'hide': return { do: 'hide', columns: names(raw.columns, 'Hiding columns') };
    case 'rename': {
      return { do: 'rename', from: name(raw.from, 'Renaming'), to: cleanName(name(raw.to, 'Renaming')) };
    }
    case 'type': {
      if (!['number', 'date', 'category', 'text'].includes(raw.type as string)) throw new ChartError('A column type is number, date, category or text.');
      return { do: 'type', column: name(raw.column, 'Changing a type'), type: raw.type as ColumnType };
    }
    case 'filter': {
      if (!FILTER_OPS.some((o) => o.id === raw.op)) throw new ChartError('Unknown filter.');
      return { do: 'filter', column: name(raw.column, 'A filter'), op: raw.op as FilterOp, value: text(raw.value) };
    }
    case 'sort': return { do: 'sort', column: name(raw.column, 'Sorting'), desc: raw.desc === true };
    case 'top': {
      const n = Number(raw.n);
      if (!Number.isInteger(n) || n < 1 || n > DATA_LIMITS.rows) throw new ChartError(`Keep a whole number of rows, from 1 to ${DATA_LIMITS.rows}.`);
      return { do: 'top', n };
    }
    case 'replace': return { do: 'replace', column: name(raw.column, 'Replacing'), from: text(raw.from), to: text(raw.to) };
    case 'group': {
      if (!Array.isArray(raw.values) || !raw.values.length || raw.values.length > 20) throw new ChartError('Grouping needs one to twenty values to compute.');
      const values = raw.values.map((v) => {
        if (!isObj(v) || !AGGREGATES.some((a) => a.id === v.fn)) throw new ChartError('Each grouped value needs sum, mean, median, count, min or max.');
        return { column: v.fn === 'count' && !v.column ? '' : name(v.column, 'A grouped value'), fn: v.fn as Aggregate };
      });
      return { do: 'group', by: Array.isArray(raw.by) && raw.by.length ? names(raw.by, 'Grouping') : [], values };
    }
    case 'longer': {
      return {
        do: 'longer', keep: Array.isArray(raw.keep) && raw.keep.length ? names(raw.keep, 'Columns to rows') : [],
        names: (typeof raw.names === 'string' && cleanName(raw.names)) || 'Name',
        values: (typeof raw.values === 'string' && cleanName(raw.values)) || 'Value',
      };
    }
    case 'wider': return { do: 'wider', names: name(raw.names, 'Rows to columns'), values: name(raw.values, 'Rows to columns') };
    case 'compute': {
      const formula = text(raw.formula, 500).trim();
      if (!formula) throw new ChartError('A computed column needs a formula.');
      parseFormula(formula);
      return { do: 'compute', name: cleanName(name(raw.name, 'A computed column')), formula };
    }
    default: throw new ChartError(`Unknown step "${String(raw.do)}".`);
  }
}

export function cleanSteps(raw: unknown): Step[] {
  if (raw == null) return [];
  if (!Array.isArray(raw)) throw new ChartError('The steps must be a list.');
  if (raw.length > MAX_STEPS) throw new ChartError(`At most ${MAX_STEPS} steps.`);
  return raw.map(cleanStep);
}

// ---- Formulas --------------------------------------------------------------------------------
//
// A small language of paperclip's own, so a formula is safe to run anywhere and gives the
// same result everywhere: numbers, columns ([Population] or Population), + - * / ^, brackets,
// and the functions below. sum, mean, min, max and count run over the whole column; prev is
// the value on the row before.

type Node =
  | { t: 'num'; v: number }
  | { t: 'col'; name: string }
  | { t: 'neg'; a: Node }
  | { t: 'bin'; op: '+' | '-' | '*' | '/' | '^'; a: Node; b: Node }
  | { t: 'fn'; name: string; args: Node[] };

export const FORMULA_FUNCTIONS: Record<string, { args: [number, number]; help: string }> = {
  sum: { args: [1, 1], help: 'the total of a column' },
  mean: { args: [1, 1], help: 'the mean of a column' },
  min: { args: [1, 1], help: 'the smallest value of a column' },
  max: { args: [1, 1], help: 'the largest value of a column' },
  count: { args: [1, 1], help: 'how many values a column has' },
  prev: { args: [1, 1], help: 'the value on the row before' },
  round: { args: [1, 2], help: 'round(x) or round(x, decimals)' },
  abs: { args: [1, 1], help: 'the value without its sign' },
};

const AGG_FNS = new Set(['sum', 'mean', 'min', 'max', 'count']);

/** Parses a formula; throws ChartError with what is wrong. */
export function parseFormula(src: string): Node {
  const tokens: { k: 'num' | 'id' | 'col' | 'op'; v: string }[] = [];
  let i = 0;
  while (i < src.length) {
    const ch = src[i];
    if (/\s/.test(ch)) { i += 1; continue; }
    if (/[0-9.]/.test(ch)) {
      const m = /^(\d+\.?\d*|\.\d+)([eE][-+]?\d+)?/.exec(src.slice(i));
      if (!m) throw new ChartError(`A number in the formula is not written right, at “${src.slice(i, i + 8)}”.`);
      tokens.push({ k: 'num', v: m[0] }); i += m[0].length; continue;
    }
    if (ch === '[') {
      const end = src.indexOf(']', i);
      if (end < 0) throw new ChartError('A column name in brackets is not closed: add “]”.');
      tokens.push({ k: 'col', v: src.slice(i + 1, end).trim() }); i = end + 1; continue;
    }
    if (/[A-Za-z_À-ɏ]/.test(ch)) {
      const m = /^[A-Za-z_À-ɏ][A-Za-z0-9_.À-ɏ]*/.exec(src.slice(i))!;
      tokens.push({ k: 'id', v: m[0] }); i += m[0].length; continue;
    }
    if ('+-*/^(),'.includes(ch)) { tokens.push({ k: 'op', v: ch }); i += 1; continue; }
    throw new ChartError(`The formula cannot use “${ch}”. Put a column name with spaces in brackets: [Column name].`);
  }
  let p = 0;
  const peek = () => tokens[p];
  const eat = (v: string) => { if (peek()?.k === 'op' && peek().v === v) { p += 1; return true; } return false; };
  const expect = (v: string) => { if (!eat(v)) throw new ChartError(`The formula is missing “${v}”.`); };

  function primary(): Node {
    const tok = tokens[p];
    if (!tok) throw new ChartError('The formula ends too early.');
    p += 1;
    if (tok.k === 'num') return { t: 'num', v: Number(tok.v) };
    if (tok.k === 'col') return { t: 'col', name: tok.v };
    if (tok.k === 'id') {
      const fn = tok.v.toLowerCase();
      if (peek()?.k === 'op' && peek().v === '(') {
        const spec = FORMULA_FUNCTIONS[fn];
        if (!spec) throw new ChartError(`There is no function ${tok.v}. The functions are ${Object.keys(FORMULA_FUNCTIONS).join(', ')}.`);
        p += 1;
        const args: Node[] = [];
        if (!eat(')')) {
          do args.push(expr()); while (eat(','));
          expect(')');
        }
        if (args.length < spec.args[0] || args.length > spec.args[1]) throw new ChartError(`${fn} takes ${spec.args[0] === spec.args[1] ? spec.args[0] : `${spec.args[0]} or ${spec.args[1]}`} value${spec.args[1] > 1 ? 's' : ''}.`);
        return { t: 'fn', name: fn, args };
      }
      return { t: 'col', name: tok.v };
    }
    if (tok.v === '(') { const e = expr(); expect(')'); return e; }
    if (tok.v === '-') return { t: 'neg', a: power() };
    if (tok.v === '+') return power();
    throw new ChartError(`The formula has “${tok.v}” where a value should be.`);
  }
  function power(): Node {
    const a = primary();
    if (eat('^')) return { t: 'bin', op: '^', a, b: unary() };
    return a;
  }
  function unary(): Node {
    if (eat('-')) return { t: 'neg', a: unary() };
    if (eat('+')) return unary();
    return power();
  }
  function term(): Node {
    let a = unary();
    for (;;) {
      if (eat('*')) a = { t: 'bin', op: '*', a, b: unary() };
      else if (eat('/')) a = { t: 'bin', op: '/', a, b: unary() };
      else return a;
    }
  }
  function expr(): Node {
    let a = term();
    for (;;) {
      if (eat('+')) a = { t: 'bin', op: '+', a, b: term() };
      else if (eat('-')) a = { t: 'bin', op: '-', a, b: term() };
      else return a;
    }
  }
  const root = expr();
  if (p < tokens.length) throw new ChartError(`The formula has something extra at “${tokens[p].v}”.`);
  return root;
}

/** The columns a formula reads. */
export function formulaColumns(node: Node, out = new Set<string>()): Set<string> {
  if (node.t === 'col') out.add(node.name);
  else if (node.t === 'neg') formulaColumns(node.a, out);
  else if (node.t === 'bin') { formulaColumns(node.a, out); formulaColumns(node.b, out); }
  else if (node.t === 'fn') node.args.forEach((a) => formulaColumns(a, out));
  return out;
}

/** The formula's value on every row: a number, or null where a value is missing or a division by zero. */
export function evalFormula(node: Node, table: Table): (number | null)[] {
  const index = new Map(table.columns.map((c, i) => [c.name, i]));
  const lower = new Map(table.columns.map((c, i) => [c.name.toLowerCase(), i]));
  const n = table.rows.length;
  const cache = new Map<Node, (number | null)[] | number | null>();

  const num = (c: Cell): number | null => (typeof c === 'number' ? c : null);
  function column(name: string): (number | null)[] {
    const i = index.get(name) ?? lower.get(name.toLowerCase());
    if (i === undefined) throw new ChartError(`The formula uses “${name}”, which is not a column.`);
    return table.rows.map((r) => num(r[i]));
  }
  function rows(node: Node): (number | null)[] {
    const v = at(node);
    return Array.isArray(v) ? v : Array.from({ length: n }, () => v);
  }
  function at(node: Node): (number | null)[] | number | null {
    const hit = cache.get(node);
    if (hit !== undefined) return hit;
    let v: (number | null)[] | number | null;
    switch (node.t) {
      case 'num': v = node.v; break;
      case 'col': v = column(node.name); break;
      case 'neg': { const a = at(node.a); v = Array.isArray(a) ? a.map((x) => (x == null ? null : -x)) : a == null ? null : -a; break; }
      case 'bin': {
        const a = at(node.a);
        const b = at(node.b);
        const f = (x: number | null, y: number | null): number | null => {
          if (x == null || y == null) return null;
          const r = node.op === '+' ? x + y : node.op === '-' ? x - y : node.op === '*' ? x * y : node.op === '/' ? (y === 0 ? null : x / y) : x ** y;
          return r == null || !Number.isFinite(r) ? null : r;
        };
        if (Array.isArray(a) || Array.isArray(b)) {
          // Each side once: rows() of a single value builds a whole column.
          const ra = rows(node.a);
          const rb = rows(node.b);
          v = ra.map((x, i) => f(x, rb[i]));
        } else v = f(a, b);
        break;
      }
      case 'fn': {
        const arg = node.args[0];
        if (AGG_FNS.has(node.name)) {
          const vals = rows(arg).filter((x): x is number => x != null);
          if (node.name === 'count') v = vals.length;
          else if (!vals.length) v = null;
          else if (node.name === 'sum') v = vals.reduce((s, x) => s + x, 0);
          else if (node.name === 'mean') v = vals.reduce((s, x) => s + x, 0) / vals.length;
          else if (node.name === 'min') v = vals.reduce((s, x) => (x < s ? x : s), vals[0]);
          else v = vals.reduce((s, x) => (x > s ? x : s), vals[0]);
        } else if (node.name === 'prev') {
          const r = rows(arg);
          v = r.map((_, i) => (i === 0 ? null : r[i - 1]));
        } else if (node.name === 'abs') {
          const a = at(arg);
          v = Array.isArray(a) ? a.map((x) => (x == null ? null : Math.abs(x))) : a == null ? null : Math.abs(a);
        } else {
          const digits = node.args[1] ? at(node.args[1]) : 0;
          const d = typeof digits === 'number' ? Math.max(0, Math.min(10, Math.round(digits))) : 0;
          const round = (x: number | null) => (x == null ? null : Math.round(x * 10 ** d) / 10 ** d);
          const a = at(arg);
          v = Array.isArray(a) ? a.map(round) : round(a);
        }
        break;
      }
    }
    cache.set(node, v);
    return v;
  }
  return rows(node);
}

// ---- Running the steps ----------------------------------------------------------------------

export type StepProblem = { step: number; message: string };

const compare = (a: Cell, b: Cell): number => {
  if (a == null || b == null) return a == null ? (b == null ? 0 : 1) : -1;
  if (typeof a === 'number' && typeof b === 'number') return a - b;
  const x = cellText(a);
  const y = cellText(b);
  return x < y ? -1 : x > y ? 1 : 0;
};

function aggregate(values: Cell[], fn: Aggregate): Cell {
  if (fn === 'count') return values.filter((v) => v != null).length;
  const nums = values.filter((v): v is number => typeof v === 'number');
  if (!nums.length) return null;
  if (fn === 'sum') return nums.reduce((s, x) => s + x, 0);
  if (fn === 'mean') return nums.reduce((s, x) => s + x, 0) / nums.length;
  if (fn === 'min') return nums.reduce((s, x) => (x < s ? x : s), nums[0]);
  if (fn === 'max') return nums.reduce((s, x) => (x > s ? x : s), nums[0]);
  const sorted = nums.slice().sort((a, b) => a - b);
  const mid = sorted.length >> 1;
  return sorted.length % 2 ? sorted[mid] : (sorted[mid - 1] + sorted[mid]) / 2;
}

const AGG_LABEL: Record<Aggregate, string> = { sum: 'Sum', mean: 'Mean', median: 'Median', count: 'Count', min: 'Min', max: 'Max' };

/** The name a grouped value gets: "Sum of Population", or "Count". */
export const groupedName = (v: { column: string; fn: Aggregate }) => cleanName(v.column ? `${AGG_LABEL[v.fn]} of ${v.column}` : AGG_LABEL[v.fn]);

/**
 * Runs the steps on a table. A step that cannot run (a missing column, a formula that does
 * not read) is skipped and reported with its position; the others still run.
 */
export function runSteps(input: Table, steps: readonly Step[], read: { decimal: DecimalMark; dates: DateOrder } = { decimal: '.', dates: 'dmy' }): { table: Table; problems: StepProblem[] } {
  let t: Table = input;
  const problems: StepProblem[] = [];
  steps.forEach((step, k) => {
    try {
      t = runStep(t, step, read);
    } catch (e) {
      if (!(e instanceof ChartError)) throw e;
      problems.push({ step: k, message: e.message });
    }
  });
  return { table: t, problems };
}

function col(t: Table, name: string): number {
  const i = t.columns.findIndex((c) => c.name === name);
  if (i < 0) throw new ChartError(`There is no column “${name}” any more.`);
  return i;
}

function runStep(t: Table, step: Step, read: { decimal: DecimalMark; dates: DateOrder }): Table {
  switch (step.do) {
    case 'hide': {
      const drop = new Set(step.columns.map((c) => col(t, c)));
      const keep = t.columns.map((_, i) => i).filter((i) => !drop.has(i));
      return { columns: keep.map((i) => t.columns[i]), rows: t.rows.map((r) => keep.map((i) => r[i])) };
    }
    case 'rename': {
      const i = col(t, step.from);
      // Steps being edited reach here unchecked: the name is cleaned as a file's would be.
      const to = cleanName(step.to);
      if (!to) throw new ChartError('Give the column its new name.');
      if (to !== step.from && t.columns.some((c) => c.name === to)) throw new ChartError(`There is already a column “${to}”.`);
      return { columns: t.columns.map((c, j) => (j === i ? { ...c, name: to } : c)), rows: t.rows };
    }
    case 'type': {
      const i = col(t, step.column);
      return {
        columns: t.columns.map((c, j) => (j === i ? { ...c, type: step.type } : c)),
        rows: t.rows.map((r) => r.map((c, j) => (j === i ? typeCell(c, step.type, read.decimal, read.dates) : c))),
      };
    }
    case 'filter': {
      const i = col(t, step.column);
      const type = t.columns[i].type;
      const want: Cell = type === 'number' || type === 'date' ? typeCell(step.value, type, read.decimal, read.dates) ?? step.value : step.value;
      const lw = step.value.toLowerCase();
      const keep = (c: Cell): boolean => {
        switch (step.op) {
          case 'empty': return c == null;
          case 'notEmpty': return c != null;
          case 'contains': return c != null && cellText(c).toLowerCase().includes(lw);
          case '=': return c != null && (typeof c === 'number' ? c === want : cellText(c).toLowerCase() === cellText(want).toLowerCase());
          case '!=': return !(c != null && (typeof c === 'number' ? c === want : cellText(c).toLowerCase() === cellText(want).toLowerCase()));
          default: {
            if (c == null) return false;
            const d = compare(c, want);
            return step.op === '>' ? d > 0 : step.op === '>=' ? d >= 0 : step.op === '<' ? d < 0 : d <= 0;
          }
        }
      };
      return { columns: t.columns, rows: t.rows.filter((r) => keep(r[i])) };
    }
    case 'sort': {
      const i = col(t, step.column);
      // Stable, and empty cells last either way.
      const rows = t.rows.map((r, k) => ({ r, k })).sort((a, b) => {
        const x = a.r[i];
        const y = b.r[i];
        if (x == null || y == null) return x == null && y == null ? a.k - b.k : x == null ? 1 : -1;
        return (step.desc ? -compare(x, y) : compare(x, y)) || a.k - b.k;
      });
      return { columns: t.columns, rows: rows.map((x) => x.r) };
    }
    case 'top': return { columns: t.columns, rows: t.rows.slice(0, step.n) };
    case 'replace': {
      const i = col(t, step.column);
      const type = t.columns[i].type;
      const to: Cell = step.to === '' ? null : typeCell(step.to, type, read.decimal, read.dates);
      const matches = (c: Cell) => (step.from === '' ? c == null : c != null && cellText(c) === step.from || (typeof c === 'number' && c === typeCell(step.from, 'number', read.decimal)));
      return { columns: t.columns, rows: t.rows.map((r) => (matches(r[i]) ? r.map((c, j) => (j === i ? to : c)) : r)) };
    }
    case 'group': {
      const by = step.by.map((b) => col(t, b));
      const vals = step.values.map((v) => (v.column ? col(t, v.column) : -1));
      const groups = new Map<string, Cell[][]>();
      for (const r of t.rows) {
        const key = JSON.stringify(by.map((i) => r[i]));
        const g = groups.get(key);
        if (g) g.push(r); else groups.set(key, [r]);
      }
      const names = step.values.map(groupedName);
      const columns: Column[] = [
        ...by.map((i) => t.columns[i]),
        ...step.values.map((v, k) => ({ name: names[k], type: 'number' as const })),
      ];
      const seen = new Set<string>();
      for (const c of columns) {
        if (seen.has(c.name)) throw new ChartError(`Two grouped columns would both be named “${c.name}”.`);
        seen.add(c.name);
      }
      const rows = [...groups.values()].map((g) => [
        ...by.map((i) => g[0][i]),
        ...step.values.map((v, k) => aggregate(vals[k] < 0 ? g.map(() => 1) : g.map((r) => r[vals[k]]), v.fn)),
      ]);
      return { columns, rows };
    }
    case 'longer': {
      const keep = step.keep.map((k) => col(t, k));
      const move = t.columns.map((_, i) => i).filter((i) => !keep.includes(i));
      if (!move.length) throw new ChartError('Every column is kept: there is nothing to turn into rows.');
      if (t.rows.length * move.length > DATA_LIMITS.rows * 2) throw new ChartError('This would make too many rows.');
      const names = cleanName(step.names) || 'Name';
      const values = cleanName(step.values) || 'Value';
      if (keep.some((i) => [names, values].includes(t.columns[i].name)) || names === values) {
        throw new ChartError('The new columns need names the kept columns do not have.');
      }
      const raw = t.rows.flatMap((r) => move.map((i) => [...keep.map((j) => r[j]), t.columns[i].name, r[i]]));
      // The names were headers (years, often) and the values come from several columns: both
      // are read again, so years become numbers and numbers stay numbers.
      const at = keep.length;
      const nameType = guessType(raw.map((r) => r[at]), read.decimal, read.dates);
      const valueType = guessType(raw.map((r) => r[at + 1]), read.decimal, read.dates);
      const columns: Column[] = [
        ...keep.map((i) => t.columns[i]),
        { name: names, type: nameType === 'text' ? 'category' : nameType },
        { name: values, type: valueType },
      ];
      const rows = raw.map((r) => r.map((c, j) => (j >= at ? typeCell(c, columns[j].type, read.decimal, read.dates) : c)));
      return { columns, rows };
    }
    case 'wider': {
      const ni = col(t, step.names);
      const vi = col(t, step.values);
      const ids = t.columns.map((_, i) => i).filter((i) => i !== ni && i !== vi);
      const newNames: string[] = [];
      const index = new Map<string, number>();
      const out = new Map<string, Cell[]>();
      for (const r of t.rows) {
        const n = cellText(r[ni]);
        if (!index.has(n)) {
          if (newNames.length + ids.length >= DATA_LIMITS.columns) throw new ChartError(`This would make more than ${DATA_LIMITS.columns} columns.`);
          index.set(n, newNames.length);
          newNames.push(n);
        }
      }
      for (const r of t.rows) {
        const key = JSON.stringify(ids.map((i) => r[i]));
        let row = out.get(key);
        if (!row) { row = [...ids.map((i) => r[i]), ...newNames.map(() => null)]; out.set(key, row); }
        row[ids.length + index.get(cellText(r[ni]))!] = r[vi];
      }
      const names = new Set(ids.map((i) => t.columns[i].name));
      const columns: Column[] = [
        ...ids.map((i) => t.columns[i]),
        ...newNames.map((n) => {
          // A cell becomes a column name: cut to one line and the length of a name.
          const base = cleanName(n) || 'Empty';
          let name = base;
          for (let k = 2; names.has(name); k++) name = `${base} (${k})`;
          names.add(name);
          return { name, type: t.columns[vi].type };
        }),
      ];
      return { columns, rows: [...out.values()] };
    }
    case 'compute': {
      const name = cleanName(step.name);
      if (!name) throw new ChartError('Give the new column a name.');
      if (t.columns.some((c) => c.name === name)) throw new ChartError(`There is already a column “${name}”.`);
      const values = evalFormula(parseFormula(step.formula), t);
      return { columns: [...t.columns, { name, type: 'number' }], rows: t.rows.map((r, i) => [...r, values[i]]) };
    }
  }
}
