import { describe, expect, it } from 'vitest';
import { dataFormatOf, decodeText, parseDate, parseNumber, readData, summarizeTable, tableToCsv } from '../src/data.ts';

const enc = (s: string) => new TextEncoder().encode(s);

describe('numbers and dates, without a locale', () => {
  it('reads numbers the way people write them, by the decimal mark', () => {
    expect(parseNumber('1234.5')).toBe(1234.5);
    expect(parseNumber('1,234.5')).toBe(1234.5);
    expect(parseNumber('1,234')).toBe(1234);
    expect(parseNumber('1,5')).toBeNull();
    expect(parseNumber('1,5', ',')).toBe(1.5);
    expect(parseNumber('1 234,5', ',')).toBe(1234.5);
    expect(parseNumber('1 234,5', ',')).toBe(1234.5);
    expect(parseNumber('1.234,5', ',')).toBe(1234.5);
    expect(parseNumber('-12 %')).toBe(-12);
    expect(parseNumber('(12)')).toBe(-12);
    expect(parseNumber('€ 3')).toBe(3);
    expect(parseNumber('3 €', ',')).toBe(3);
    expect(parseNumber('−4')).toBe(-4);
    expect(parseNumber('1e3')).toBe(1000);
    expect(parseNumber('abc')).toBeNull();
    expect(parseNumber('12 abc')).toBeNull();
  });

  it('reads dates into ISO text, day or month first', () => {
    expect(parseDate('2026-12-02')).toBe('2026-12-02');
    expect(parseDate('2026-12')).toBe('2026-12-01');
    expect(parseDate('2026/12/02 14:30')).toBe('2026-12-02T14:30');
    expect(parseDate('02/12/2026')).toBe('2026-12-02');
    expect(parseDate('02/12/2026', 'mdy')).toBe('2026-02-12');
    expect(parseDate('31/02/2026')).toBeNull();
    expect(parseDate('02.12.26')).toBe('2026-12-02');
    expect(parseDate('2026')).toBeNull();
  });

  it('finds the format of a document and its encoding', () => {
    expect(dataFormatOf('text/csv')).toBe('csv');
    expect(dataFormatOf('application/octet-stream', 'x.TSV')).toBe('csv');
    expect(dataFormatOf('application/json')).toBe('json');
    expect(dataFormatOf('application/pdf', 'a.pdf')).toBeNull();
    expect(decodeText(new Uint8Array([0xef, 0xbb, 0xbf, 0x61])).text).toBe('a');
    // "é" in Windows-1252 is not valid UTF-8.
    expect(decodeText(new Uint8Array([0x63, 0x61, 0x66, 0xe9]))).toEqual({ text: 'café', encoding: 'windows-1252' });
  });
});

describe('reading a CSV', () => {
  it('guesses a French export: semicolons, decimal commas, dates day first', () => {
    const r = readData(enc('Région;Date;Taux\nÎle-de-France;02/12/2026;1 234,5\nBretagne;03/12/2026;7,25\n'), 'csv');
    expect(r.used).toMatchObject({ delimiter: ';', decimal: ',', header: true, dates: 'dmy', encoding: 'utf-8' });
    expect(r.table.columns).toEqual([{ name: 'Région', type: 'category' }, { name: 'Date', type: 'date' }, { name: 'Taux', type: 'number' }]);
    expect(r.table.rows).toEqual([['Île-de-France', '2026-12-02', 1234.5], ['Bretagne', '2026-12-03', 7.25]]);
  });

  it('reads quotes, line breaks inside them, and a tab-separated paste', () => {
    const r = readData('name,note\n"Smith, J.","said ""no""\nthen left"\n', 'csv');
    expect(r.table.rows).toEqual([['Smith, J.', 'said "no"\nthen left']]);
    const t = readData('Country\tGDP\nFrance\t2.9\nItaly\t2.1', 'csv');
    expect(t.used.delimiter).toBe('\t');
    expect(t.table.rows).toEqual([['France', 2.9], ['Italy', 2.1]]);
  });

  it('takes a row of years as names, and a first row of plain data as data', () => {
    const wide = readData('country,2010,2011,2012\nFrance,1.2,1.5,1.9\nItaly,0.8,0.9,1\n', 'csv');
    expect(wide.used.header).toBe(true);
    expect(wide.table.columns.map((c) => c.name)).toEqual(['country', '2010', '2011', '2012']);
    const bare = readData('1,2\n3,4\n5,6\n', 'csv');
    expect(bare.used.header).toBe(false);
    expect(bare.table.columns.map((c) => c.name)).toEqual(['Column 1', 'Column 2']);
    expect(bare.table.rows).toHaveLength(3);
  });

  it('leaves out what does not read, and says so', () => {
    const r = readData('a,b\n1,x\n2,y\n3,z\n4,w\n5,v\n6,u\n7,t\n8,s\n9,r\n10,q\nnope,p\n', 'csv');
    expect(r.table.columns[0].type).toBe('number');
    expect(r.table.rows.at(-1)![0]).toBeNull();
    expect(r.notes.join(' ')).toContain('1 cell in “a” is not a number');
    expect(readData('a,b\nn/a,1\n2,2\n', 'csv').notes).toEqual([]);
  });

  it('follows the settings a person gives over the guesses', () => {
    const r = readData('a;b\n1,5;2\n', 'csv', { delimiter: ';', decimal: '.', header: false });
    expect(r.used).toMatchObject({ delimiter: ';', decimal: '.', header: false });
    // No header: the names are data, so neither column reads as numbers.
    expect(r.table.rows).toEqual([['a', 'b'], ['1,5', '2']]);
  });

  it('names columns uniquely', () => {
    expect(readData('a,a,\n1,2,3\n', 'csv').table.columns.map((c) => c.name)).toEqual(['a', 'a (2)', 'Column 3']);
  });
});

describe('reading JSON', () => {
  it('reads a list of records, flattening nested fields', () => {
    const r = readData('[{"country":"France","gdp":{"2024":2.9}},{"country":"Italy","gdp":{"2024":2.1},"note":"est."}]', 'json');
    expect(r.table.columns.map((c) => c.name)).toEqual(['country', 'gdp.2024', 'note']);
    expect(r.table.rows).toEqual([['France', 2.9, null], ['Italy', 2.1, 'est.']]);
  });

  it('reads {columns, rows}, an object of lists, and a list picked inside the file', () => {
    expect(readData('{"columns":["x","y"],"rows":[[1,2],[3,4]]}', 'json').table.rows).toEqual([[1, 2], [3, 4]]);
    expect(readData('{"year":[2020,2021],"value":[5,6]}', 'json').table.rows).toEqual([[2020, 5], [2021, 6]]);
    const nested = '{"meta":{"source":"x"},"data":{"a":[{"v":1}],"b":[{"w":2},{"w":3}]}}';
    const first = readData(nested, 'json');
    expect(first.lists).toEqual(['data.a', 'data.b']);
    expect(first.used.path).toBe('data.a');
    expect(readData(nested, 'json', { path: 'data.b' }).table.rows).toEqual([[2], [3]]);
  });

  it('says plainly when there is nothing to read', () => {
    expect(() => readData('{"a":1}', 'json')).toThrow('no list of rows');
    expect(() => readData('{oops', 'json')).toThrow('not valid JSON');
    expect(() => readData('', 'csv')).toThrow('empty');
  });
});

describe('a table, out again', () => {
  it('writes CSV with quotes where needed', () => {
    expect(tableToCsv({ columns: [{ name: 'a,b', type: 'text' }, { name: 'n', type: 'number' }], rows: [['x "y"', 1.5], [null, null]] }))
      .toBe('"a,b",n\r\n"x ""y""",1.5\r\n,');
  });

  it('sums up a table for an AI: columns, ranges, a few rows', () => {
    const s = summarizeTable(readData('d,v,c\n2024-01-01,3,a\n2024-02-01,1,b\n2024-03-01,,a\n', 'csv').table, 2);
    expect(s.rows).toBe(3);
    expect(s.columns[0]).toMatchObject({ name: 'd', type: 'date', min: '2024-01-01', max: '2024-03-01' });
    expect(s.columns[1]).toMatchObject({ type: 'number', min: 1, max: 3, empty: 1 });
    expect(s.sample).toHaveLength(2);
  });

  it('cuts long text short in the summary, so a column of paragraphs stays small', () => {
    const s = summarizeTable(readData(`note,v\n"${'word '.repeat(100)}",1\n`, 'csv').table);
    expect(s.columns[0].examples[0]).toBe(`${'word '.repeat(20)}…`);
    expect(s.sample[0][0]).toBe(`${'word '.repeat(20)}…`);
  });
});
