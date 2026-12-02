import { describe, expect, it } from 'vitest';
import { readData, type Table } from '../src/data.ts';
import { cleanStep, cleanSteps, evalFormula, parseFormula, runSteps, type Step } from '../src/steps.ts';

const table = (csv: string): Table => readData(csv, 'csv').table;

const gdp = table('country,continent,year,gdp\nFrance,Europe,2022,2.8\nFrance,Europe,2023,3.0\nItaly,Europe,2022,2.0\nItaly,Europe,2023,2.2\nJapan,Asia,2023,4.2\n');

const run = (t: Table, ...steps: Step[]) => runSteps(t, steps.map(cleanStep));

describe('table steps', () => {
  it('hides, renames and retypes columns', () => {
    const { table: t, problems } = run(gdp, { do: 'hide', columns: ['continent'] }, { do: 'rename', from: 'gdp', to: 'GDP' }, { do: 'type', column: 'year', type: 'category' });
    expect(problems).toEqual([]);
    expect(t.columns).toEqual([{ name: 'country', type: 'category' }, { name: 'year', type: 'category' }, { name: 'GDP', type: 'number' }]);
    expect(t.rows[0]).toEqual(['France', '2022', 2.8]);
  });

  it('filters, sorts and keeps the first rows', () => {
    const { table: t } = run(gdp, { do: 'filter', column: 'year', op: '>=', value: '2023' }, { do: 'sort', column: 'gdp', desc: true }, { do: 'top', n: 2 });
    expect(t.rows.map((r) => r[0])).toEqual(['Japan', 'France']);
    expect(run(gdp, { do: 'filter', column: 'country', op: '=', value: 'italy' }).table.rows).toHaveLength(2);
    expect(run(gdp, { do: 'filter', column: 'country', op: 'contains', value: 'an' }).table.rows).toHaveLength(3);
  });

  it('replaces a value by a rule, which still applies to a new version of the file', () => {
    const t = table('country,v\nFance,1\nFrance,2\nn/a,3\n');
    const { table: out } = run(t, { do: 'replace', column: 'country', from: 'Fance', to: 'France' }, { do: 'replace', column: 'country', from: '', to: 'Unknown' });
    expect(out.rows.map((r) => r[0])).toEqual(['France', 'France', 'Unknown']);
  });

  it('groups and summarises', () => {
    const { table: t } = run(gdp, { do: 'group', by: ['continent'], values: [{ column: 'gdp', fn: 'sum' }, { column: '', fn: 'count' }, { column: 'gdp', fn: 'median' }] });
    expect(t.columns.map((c) => c.name)).toEqual(['continent', 'Sum of gdp', 'Count', 'Median of gdp']);
    expect(t.rows[0][0]).toBe('Europe');
    expect(t.rows[0][1]).toBeCloseTo(10);
    expect(t.rows[0].slice(2)).toEqual([4, 2.5]);
    expect(t.rows[1]).toEqual(['Asia', 4.2, 1, 4.2]);
  });

  it('turns a wide table long, reading the years as numbers, and back', () => {
    const wide = table('country,2010,2011\nFrance,1.2,1.5\nItaly,0.8,0.9\n');
    const { table: long } = run(wide, { do: 'longer', keep: ['country'], names: 'year', values: 'rate' });
    expect(long.columns).toEqual([{ name: 'country', type: 'category' }, { name: 'year', type: 'number' }, { name: 'rate', type: 'number' }]);
    expect(long.rows).toEqual([['France', 2010, 1.2], ['France', 2011, 1.5], ['Italy', 2010, 0.8], ['Italy', 2011, 0.9]]);
    const { table: back } = run(long, { do: 'wider', names: 'year', values: 'rate' });
    expect(back.columns.map((c) => c.name)).toEqual(['country', '2010', '2011']);
    expect(back.rows).toEqual([['France', 1.2, 1.5], ['Italy', 0.8, 0.9]]);
  });

  it('adds a computed column: a share of the total, a change from the row before', () => {
    const t = table('y,v\n2020,10\n2021,15\n2022,25\n');
    const { table: out, problems } = run(t,
      { do: 'compute', name: 'share', formula: '[v] / sum(v) * 100' },
      { do: 'compute', name: 'change', formula: 'v - prev(v)' },
      { do: 'compute', name: 'r', formula: 'round(v / 3, 1)' });
    expect(problems).toEqual([]);
    expect(out.rows.map((r) => r.slice(2))).toEqual([[20, null, 3.3], [30, 5, 5], [50, 10, 8.3]]);
  });

  it('skips a step whose column is gone, says which, and runs the others', () => {
    const { table: t, problems } = run(gdp, { do: 'hide', columns: ['population'] }, { do: 'top', n: 1 });
    expect(problems).toEqual([{ step: 0, message: 'There is no column “population” any more.' }]);
    expect(t.rows).toHaveLength(1);
  });

  it('refuses steps that cannot be stored', () => {
    expect(() => cleanStep({ do: 'drop' })).toThrow('Unknown step');
    expect(() => cleanStep({ do: 'top', n: 0 })).toThrow('from 1 to 50000');
    expect(() => cleanStep({ do: 'compute', name: 'x', formula: 'alert(1)' })).toThrow('no function alert');
    expect(() => cleanSteps(Array.from({ length: 41 }, () => ({ do: 'top', n: 1 })))).toThrow('At most 40');
  });
});

describe('formulas', () => {
  const t = table('a,b,Long name\n1,2,10\n3,0,20\n,4,30\n');

  it('respects precedence and brackets, and leaves gaps where a value is missing', () => {
    expect(evalFormula(parseFormula('a + b * 2'), t)).toEqual([5, 3, null]);
    expect(evalFormula(parseFormula('(a + b) * 2'), t)).toEqual([6, 6, null]);
    expect(evalFormula(parseFormula('-a ^ 2'), t)).toEqual([-1, -9, null]);
    expect(evalFormula(parseFormula('a / b'), t)).toEqual([0.5, null, null]);
    expect(evalFormula(parseFormula('[Long name] / 10'), t)).toEqual([1, 2, 3]);
    expect(evalFormula(parseFormula('abs(-b) + count(a)'), t)).toEqual([4, 2, 6]);
  });

  it('computes a share of a column total in one pass, not once per row', () => {
    const big = table(`a\n${Array.from({ length: 20_000 }, (_, i) => i + 1).join('\n')}\n`);
    const start = performance.now();
    const v = evalFormula(parseFormula('[a] / sum([a]) * 100'), big);
    expect(performance.now() - start).toBeLessThan(500);
    expect(v[19_999]).toBeCloseTo((20_000 / 200_010_000) * 100, 10);
  });

  it('says what is wrong in a formula', () => {
    expect(() => parseFormula('a +')).toThrow('ends too early');
    expect(() => parseFormula('(a')).toThrow('missing “)”');
    expect(() => parseFormula('a ; b')).toThrow('cannot use “;”');
    expect(() => parseFormula('[open')).toThrow('not closed');
    expect(() => evalFormula(parseFormula('zzz'), t)).toThrow('not a column');
  });
});

describe('names that steps make', () => {
  it('are one line, trimmed and cut like the names of a file', () => {
    const long = 'x'.repeat(300);
    const t = table(`k,v\n${long},1\nb,2\n`);
    const wide = runSteps(t, [{ do: 'wider', names: 'k', values: 'v' }]).table;
    expect(wide.columns.map((c) => c.name)).toEqual(['x'.repeat(120), 'b']);
    const raw: Step[] = [
      { do: 'rename', from: 'v', to: '  Value\n of  k ' },
      { do: 'compute', name: ' Double\t', formula: '[Value of k] * 2' },
      { do: 'longer', keep: ['k'], names: ' Measure ', values: '  ' },
    ];
    const r = runSteps(t, raw);
    expect(r.problems).toEqual([]);
    expect(r.table.columns.map((c) => c.name)).toEqual(['k', 'Measure', 'Value']);
    expect(runSteps(t, raw.slice(0, 2)).table.columns.map((c) => c.name)).toEqual(['k', 'Value of k', 'Double']);
  });

  it('skip a rename or a computed column with no name, keeping the column as it was', () => {
    const r = runSteps(gdp, [{ do: 'rename', from: 'gdp', to: '  ' }, { do: 'compute', name: '', formula: 'gdp * 2' }]);
    expect(r.problems.map((p) => [p.step, p.message])).toEqual([[0, 'Give the column its new name.'], [1, 'Give the new column a name.']]);
    expect(r.table.columns.map((c) => c.name)).toEqual(gdp.columns.map((c) => c.name));
  });
});
