import { describe, expect, it } from 'vitest';
import { applyOp, normalizeOp, OpError, type Op } from '../src/ops.ts';
import { emptyBoard, INBOX, type Actor, type Board } from '../src/model.ts';
import type { Chart } from '../src/charts.ts';
import { writingOf } from '../src/writing.ts';

const me: Actor = { kind: 'user', id: 'u1', name: 'Me' };
let clock = 0;
const ctx = () => ({ at: new Date(Date.UTC(2026, 11, 2, 10, 0, clock++)).toISOString(), by: me });
const run = (b: Board, ...ops: Op[]) => ops.reduce((acc, op) => applyOp(acc, op, ctx()), b);
const titles = (b: Board, topic: string) => b.capsules.filter((c) => c.topic === topic).sort((a, c) => a.order - c.order).map((c) => c.title);

const add = (id: string, title: string, topic = INBOX, before: string | null = null): Op =>
  ({ op: 'addCapsule', capsule: { id, title, topic, before } });

describe('applyOp', () => {
  it('points a capsule at a library source with a locator, and writes nothing when there is none', () => {
    let b = run(emptyBoard(), add('c-a', 'A'), { op: 'addCapsule', capsule: { id: 'c-b', title: 'B', sourceId: 'src_Abc-123_x', locator: 'p. 12' } });
    expect(b.capsules.find((c) => c.id === 'c-a')).not.toHaveProperty('sourceId');
    expect(b.capsules.find((c) => c.id === 'c-b')).toMatchObject({ sourceId: 'src_Abc-123_x', locator: 'p. 12' });
    b = run(b, { op: 'updateCapsule', id: 'c-a', patch: { sourceId: 'src_Other' } });
    expect(b.capsules.find((c) => c.id === 'c-a')?.history.at(-1)?.note).toBe('Edited library source');
    // The same locator, or clearing a source that was never set, changes nothing.
    expect(applyOp(b, { op: 'updateCapsule', id: 'c-b', patch: { locator: 'p. 12' } }, ctx())).toBe(b);
    const plain = run(b, add('c-c', 'C'));
    expect(applyOp(plain, { op: 'updateCapsule', id: 'c-c', patch: { sourceId: '' } }, ctx())).toBe(plain);
    expect(() => run(b, { op: 'updateCapsule', id: 'c-a', patch: { sourceId: '../etc/passwd' } })).toThrow(/source id is not valid/);
  });

  it('adds capsules in order and records who added them', () => {
    const b = run(emptyBoard(), add('c-a', 'A'), add('c-b', 'B'), add('c-c', 'C', INBOX, 'c-a'));
    expect(titles(b, INBOX)).toEqual(['C', 'A', 'B']);
    expect(b.capsules[0].origin).toEqual(me);
    expect(b.capsules[0].history.at(-1)?.note).toBe('Added');
  });

  it('never modifies the board it is given', () => {
    const b0 = run(emptyBoard(), add('c-a', 'A'));
    const snapshot = JSON.stringify(b0);
    run(b0, { op: 'updateCapsule', id: 'c-a', patch: { title: 'A2' } }, { op: 'deleteCapsule', id: 'c-a' });
    expect(JSON.stringify(b0)).toBe(snapshot);
  });

  it('returns the same board when a change does nothing', () => {
    const b0 = run(emptyBoard(), add('c-a', 'A'), add('c-b', 'B'));
    expect(applyOp(b0, { op: 'updateCapsule', id: 'c-a', patch: { title: 'A' } }, ctx())).toBe(b0);
    expect(applyOp(b0, { op: 'moveCapsule', id: 'c-a', topic: INBOX, before: 'c-b' }, ctx())).toBe(b0);
    expect(applyOp(b0, { op: 'moveCapsule', id: 'c-b', topic: INBOX, before: null }, ctx())).toBe(b0);
  });

  it('moves capsules between topics and logs the move', () => {
    let b = emptyBoard([{ id: 'hook', title: 'Hook' }]);
    b = run(b, add('c-a', 'A'), add('c-b', 'B'), { op: 'moveCapsule', id: 'c-b', topic: 'hook', before: null });
    expect(titles(b, 'hook')).toEqual(['B']);
    expect(b.capsules.find((c) => c.id === 'c-b')?.history.at(-1)?.note).toBe('Moved to “Hook”');
    b = run(b, { op: 'moveCapsule', id: 'c-a', topic: 'hook', before: 'c-b' });
    expect(titles(b, 'hook')).toEqual(['A', 'B']);
  });

  it('describes edits in the history', () => {
    const b = run(emptyBoard(), add('c-a', 'A'), { op: 'updateCapsule', id: 'c-a', patch: { status: 'ready', detail: 'x', source: 'y' } });
    expect(b.capsules[0].history.at(-1)?.note).toBe('Status: Ready · Edited detail, source');
  });

  it('moves deleted capsules to the trash and restores them', () => {
    let b = run(emptyBoard([{ id: 'hook', title: 'Hook' }]), add('c-a', 'A', 'hook'), { op: 'deleteCapsule', id: 'c-a' });
    expect(b.capsules).toHaveLength(0);
    expect(b.trash[0]).toMatchObject({ id: 'c-a', deletedBy: me });
    b = run(b, { op: 'deleteTopic', id: 'hook' }, { op: 'restoreCapsule', id: 'c-a' });
    expect(b.capsules[0]).toMatchObject({ id: 'c-a', topic: INBOX });
    expect(b.capsules[0]).not.toHaveProperty('deletedAt');
  });

  it('refuses invalid changes with a message the person can act on', () => {
    const b = run(emptyBoard([{ id: 'hook', title: 'Hook' }]), add('c-a', 'A', 'hook'));
    const bad: [Op, RegExp][] = [
      [add('c-b', '   '), /needs a title/],
      [add('c-a', 'dup'), /already exists/],
      [{ op: 'updateCapsule', id: 'c-a', patch: { type: 'nope' as never } }, /Unknown kind/],
      [{ op: 'updateCapsule', id: 'c-a', patch: { title: 'x'.repeat(161) } }, /too long/],
      [{ op: 'deleteTopic', id: 'hook' }, /Move or delete its capsules first/],
      [{ op: 'deleteTopic', id: INBOX }, /cannot be deleted/],
      [{ op: 'updateCapsule', id: 'c-zz', patch: { title: 'x' } }, /no longer exists/],
    ];
    for (const [op, msg] of bad) expect(() => applyOp(b, op, ctx())).toThrow(msg);
    try { applyOp(b, bad[0][0], ctx()); } catch (e) { expect(e).toBeInstanceOf(OpError); }
  });

  it('keeps the Unsorted area first when topics move', () => {
    let b = emptyBoard([{ id: 't-a', title: 'A' }, { id: 't-b', title: 'B' }]);
    expect(applyOp(b, { op: 'moveTopic', id: 't-a', dir: -1 }, ctx())).toBe(b);
    b = run(b, { op: 'moveTopic', id: 't-a', dir: 1 });
    expect(b.topics.map((t) => t.id)).toEqual([INBOX, 't-b', 't-a']);
  });

  it('is deterministic: replaying the same log gives the same board', () => {
    const log: { op: Op; at: string }[] = [];
    const ops: Op[] = [add('c-a', 'A'), add('c-b', 'B'), add('c-c', 'C'),
      { op: 'addTopic', topic: { id: 't-x', title: 'X' } },
      { op: 'moveCapsule', id: 'c-c', topic: 't-x', before: null },
      { op: 'updateCapsule', id: 'c-a', patch: { status: 'written' } },
      { op: 'deleteCapsule', id: 'c-b' }];
    let b1 = emptyBoard();
    for (const op of ops) { const c = ctx(); log.push({ op, at: c.at }); b1 = applyOp(b1, op, c); }
    const b2 = log.reduce((b, e) => applyOp(b, e.op, { at: e.at, by: me }), emptyBoard());
    expect(b2).toEqual(b1);
  });
});

describe('normalizeOp', () => {
  it('fills in missing ids so the logged change is complete', () => {
    const op = normalizeOp({ op: 'addCapsule', capsule: { title: 'A' } });
    expect(op.op === 'addCapsule' && op.capsule.id).toMatch(/^c-/);
  });
  it('rejects unknown and malformed changes', () => {
    expect(() => normalizeOp({ op: 'dropTable' })).toThrow(/Unknown change/);
    expect(() => normalizeOp({ op: 'moveCapsule', id: '../x', topic: INBOX })).toThrow(/not valid/);
    expect(() => normalizeOp('x')).toThrow(OpError);
  });
});

describe('a chart on a capsule (lot 8)', () => {
  const chart = (c: Record<string, unknown>) => c as unknown as Chart;
  const fig = run(emptyBoard(), { op: 'addCapsule', capsule: { id: 'c-fig', title: 'Rates', type: 'figure', chart: chart({ kind: 'bar', x: 'c', y: ['v'] }) } });

  it('is stored complete when a capsule is added with one, and absent otherwise', () => {
    expect(fig.capsules[0].chart).toMatchObject({ v: 1, kind: 'bar', x: 'c', y: ['v'], combine: 'sum', steps: [] });
    expect(run(emptyBoard(), add('c-a', 'A')).capsules[0]).not.toHaveProperty('chart');
  });

  it('is set, changed and removed by updateCapsule, with history; the same settings change nothing', () => {
    const set = run(fig, { op: 'updateCapsule', id: 'c-fig', patch: { chart: chart({ kind: 'line', x: 'date', y: ['rate'] }) } });
    const c = set.capsules[0];
    expect(c.chart).toMatchObject({ v: 1, kind: 'line', y: ['rate'] });
    expect(c.history.at(-1)!.note).toBe('Edited chart');
    expect(applyOp(set, { op: 'updateCapsule', id: 'c-fig', patch: { chart: c.chart } }, ctx())).toBe(set);
    const removed = run(set, { op: 'updateCapsule', id: 'c-fig', patch: { chart: null } });
    expect(removed.capsules[0]).not.toHaveProperty('chart');
    expect(removed.capsules[0].history.at(-1)!.note).toBe('Edited chart');
  });

  it('replays to the same board, so browsers and the API agree', () => {
    const op: Op = { op: 'updateCapsule', id: 'c-fig', patch: { chart: chart({ kind: 'line', x: 'date', y: ['rate'], steps: [{ do: 'top', n: 5 }] }) } };
    const at = { at: '2026-12-02T10:00:00.000Z', by: me };
    expect(applyOp(fig, op, at)).toEqual(applyOp(fig, op, at));
  });

  it('refuses a chart that cannot be stored, and leaves the board as it was', () => {
    expect(() => run(fig, { op: 'updateCapsule', id: 'c-fig', patch: { chart: chart({ kind: 'sunburst' }) } })).toThrow(/The chart:/);
    expect(() => run(fig, { op: 'updateCapsule', id: 'c-fig', patch: { chart: chart({ kind: 'bar', steps: [{ do: 'drop' }] }) } })).toThrow(OpError);
    expect(fig.capsules[0].chart?.kind).toBe('bar');
  });
});

describe('written text on a capsule (lot 4)', () => {
  const other: Actor = { kind: 'user', id: 'u2', name: 'Other' };
  const at = (min: number) => new Date(Date.UTC(2026, 11, 2, 12, min)).toISOString();
  const edit = (b: Board, text: string, min: number, by = me) => applyOp(b, { op: 'updateCapsule', id: 'c-a', patch: { text } }, { at: at(min), by });

  it('makes a capsule written when it gets text, unless the change sets a status', () => {
    let b = run(emptyBoard(), add('c-a', 'A'), add('c-b', 'B'));
    b = edit(b, 'First words.', 0);
    expect(b.capsules.find((c) => c.id === 'c-a')).toMatchObject({ text: 'First words.', status: 'written' });
    expect(b.capsules.find((c) => c.id === 'c-a')?.history.at(-1)?.note).toBe('Status: Written · Edited text');
    b = run(b, { op: 'updateCapsule', id: 'c-b', patch: { text: 'Draft.', status: 'progress' } });
    expect(b.capsules.find((c) => c.id === 'c-b')?.status).toBe('progress');
    // A new capsule with text, as a split makes, is written unless it says otherwise.
    b = run(b, { op: 'addCapsule', capsule: { id: 'c-c', title: 'C', text: 'Second half.' } });
    expect(b.capsules.find((c) => c.id === 'c-c')?.status).toBe('written');
  });

  it('merges one person\'s edits minutes apart into one history line, and keeps others apart', () => {
    let b = run(emptyBoard(), add('c-a', 'A'));
    b = edit(b, 'One.', 0);
    b = edit(b, 'One. Two.', 1);
    b = edit(b, 'One. Two. Three.', 5);
    const notes = () => b.capsules[0].history.map((h) => `${h.by.id} ${h.note}`);
    expect(notes()).toEqual(['u1 Added', 'u1 Status: Written · Edited text', 'u1 Edited text']);
    expect(b.capsules[0].history.at(-1)?.at).toBe(at(5));
    b = edit(b, 'One. Two. Three. Four.', 6, other);
    b = edit(b, 'One. Two. Three. Four. Five.', 30, other);
    expect(notes().slice(-2)).toEqual(['u2 Edited text', 'u2 Edited text']);
  });

  it('removes the field when the text is cleared, and replays to the same board', () => {
    const log: Op[] = [add('c-a', 'A'), { op: 'updateCapsule', id: 'c-a', patch: { text: '  Hello  ' } }, { op: 'updateCapsule', id: 'c-a', patch: { text: '' } }];
    const replay = () => log.reduce((acc, op, i) => applyOp(acc, op, { at: at(i), by: me }), emptyBoard());
    const b = replay();
    expect(b.capsules[0]).not.toHaveProperty('text');
    expect(b.capsules[0].status).toBe('written');
    expect(JSON.stringify(replay())).toBe(JSON.stringify(b));
    expect(() => run(b, { op: 'updateCapsule', id: 'c-a', patch: { text: 'x'.repeat(20_001) } })).toThrow(/text is too long/);
  });
});

describe('a request for the AI on a capsule (lot 31)', () => {
  it('keeps what was asked with the request, says it once in the history, and removes it when cleared', () => {
    let b = run(emptyBoard(), add('c-a', 'A'));
    b = run(b, { op: 'updateCapsule', id: 'c-a', patch: { aiRequest: 'waiting', ask: '  Find a source for this.  ' } });
    expect(b.capsules[0]).toMatchObject({ aiRequest: 'waiting', ask: 'Find a source for this.' });
    expect(b.capsules[0].history.at(-1)?.note).toBe('Asked AI to enhance');
    b = run(b, { op: 'updateCapsule', id: 'c-a', patch: { ask: 'Find two sources.' } });
    expect(b.capsules[0].history.at(-1)?.note).toBe('Edited request to the AI');
    b = run(b, { op: 'updateCapsule', id: 'c-a', patch: { aiRequest: 'done' } });
    expect(b.capsules[0].history.at(-1)?.note).toBe('Enhanced by AI');
    b = run(b, { op: 'updateCapsule', id: 'c-a', patch: { aiRequest: null, ask: '' } });
    expect(b.capsules[0]).not.toHaveProperty('ask');
    expect(b.capsules[0].aiRequest).toBeNull();
    // A new capsule may come asked already; too long a request is refused.
    b = run(b, { op: 'addCapsule', capsule: { id: 'c-b', title: 'B', aiRequest: 'waiting', ask: 'Write it up.' } });
    expect(b.capsules.find((c) => c.id === 'c-b')).toMatchObject({ aiRequest: 'waiting', ask: 'Write it up.' });
    expect(() => run(b, { op: 'updateCapsule', id: 'c-b', patch: { ask: 'x'.repeat(1001) } })).toThrow(/request to the AI is too long/);
  });

  it('replays to the same board, and is undone like any field', () => {
    const log: Op[] = [add('c-a', 'A'), { op: 'updateCapsule', id: 'c-a', patch: { aiRequest: 'waiting', ask: 'Check the date.' } }];
    const replay = () => log.reduce((acc, op, i) => applyOp(acc, op, { at: new Date(Date.UTC(2026, 11, 3, 8, i)).toISOString(), by: me }), emptyBoard());
    expect(JSON.stringify(replay())).toBe(JSON.stringify(replay()));
    expect(replay().capsules[0].ask).toBe('Check the date.');
  });
});

describe('a figure\'s own display on its capsule (lot 34)', () => {
  it('is checked, stored, undone by null, and absent when the capsule follows the layout', () => {
    let b = run(emptyBoard(), add('c-a', 'A'), { op: 'addCapsule', capsule: { id: 'c-b', title: 'B', display: { breakBefore: true } } });
    expect(b.capsules.find((c) => c.id === 'c-a')).not.toHaveProperty('display');
    expect(b.capsules.find((c) => c.id === 'c-b')?.display).toEqual({ breakBefore: true });
    b = run(b, { op: 'updateCapsule', id: 'c-a', patch: { display: { width: 45.4, align: 'right' } } });
    expect(b.capsules.find((c) => c.id === 'c-a')?.display).toEqual({ width: 45, align: 'right' });
    // The same display changes nothing; an empty one is none.
    expect(applyOp(b, { op: 'updateCapsule', id: 'c-a', patch: { display: { width: 45, align: 'right' } } }, ctx())).toBe(b);
    b = run(b, { op: 'updateCapsule', id: 'c-b', patch: { display: { breakBefore: false } } });
    expect(b.capsules.find((c) => c.id === 'c-b')).not.toHaveProperty('display');
    // An app may send anything: the check, not the type, refuses it.
    expect(() => run(b, { op: 'updateCapsule', id: 'c-a', patch: { display: { align: 'middle' } } } as unknown as Op)).toThrow(/left, center, right/);
  });
});

describe('writing settings (lot 4)', () => {
  it('start from the defaults, change by updateWriting, and refuse what cannot be stored', () => {
    const b0 = emptyBoard();
    const b = run(b0, normalizeOp({ op: 'updateWriting', patch: { preset: 'thesis', citations: 'author-date', style: ' For a jury. ', length: '8000' } }));
    expect(b.writing).toEqual({ preset: 'thesis', citations: 'author-date', style: 'For a jury.', length: 8000 });
    expect(applyOp(b, { op: 'updateWriting', patch: { length: 8000 } }, ctx())).toBe(b);
    expect(run(b, { op: 'updateWriting', patch: { length: null } }).writing?.length).toBeNull();
    expect(() => run(b, { op: 'updateWriting', patch: { preset: 'novel' as never } })).toThrow(OpError);
    expect(() => run(b, { op: 'updateWriting', patch: { citations: 'mla' as never } })).toThrow('A citation style is notes, author-date or numbered.');
    expect(() => run(b, { op: 'updateWriting', patch: { length: 2.5 } })).toThrow(/whole number of words/);
    expect(() => normalizeOp({ op: 'updateWriting' })).toThrow('Nothing to change.');
  });

  it('merge a layout change into what the board keeps, take a setting back with null, and replay the same (lot 26)', () => {
    const ops: Op[] = [
      normalizeOp({ op: 'updateWriting', patch: { layout: { styles: { h1: { font: 'lora', size: '18' } }, page: { numbers: { from: 2 } } } } }),
      { op: 'updateWriting', patch: { layout: { styles: { h1: { color: '#ABCDEF' } } } } },
      { op: 'updateWriting', patch: { style: 'Short.' } },
      { op: 'updateWriting', patch: { layout: { styles: { h1: { size: null } }, page: null } } },
    ];
    const b = run(emptyBoard(), ...ops);
    // Merged, not replaced; null took the size and the page back to the preset's; the rest stays.
    expect(b.writing?.layout).toEqual({ styles: { h1: { font: 'lora', color: '#abcdef' } } });
    expect(b.writing?.style).toBe('Short.');
    // The same log gives the same board, as a browser and the API replay it.
    clock = 0;
    const again = run(emptyBoard(), ...ops);
    expect(JSON.stringify(again.writing)).toBe(JSON.stringify(b.writing));
    // A change that changes nothing returns the board as it was.
    expect(applyOp(b, { op: 'updateWriting', patch: { layout: { styles: { h1: { font: 'lora' } } } } }, ctx())).toBe(b);
    // Taking the last setting back leaves no layout at all.
    expect(run(b, { op: 'updateWriting', patch: { layout: { styles: null } } }).writing).not.toHaveProperty('layout');
    expect(() => run(b, { op: 'updateWriting', patch: { layout: { styles: { h1: { size: 500 } } } } })).toThrow(OpError);
  });

  it('have a language since lot 6: none until one is chosen (read as English), one of the piece languages', () => {
    const old = run(emptyBoard(), { op: 'updateWriting', patch: { length: 10 } });
    expect(old.writing).not.toHaveProperty('language');
    expect(writingOf(old).language).toBe('en');
    // Changing something else keeps it unchosen; choosing English chooses it.
    expect(run(old, { op: 'updateWriting', patch: { style: 'Short.' } }).writing).not.toHaveProperty('language');
    expect(run(old, { op: 'updateWriting', patch: { language: 'en' } }).writing?.language).toBe('en');
    expect(applyOp(old, { op: 'updateWriting', patch: { length: 10 } }, ctx())).toBe(old);
    expect(run(emptyBoard(), { op: 'updateWriting', patch: { language: 'fr' } }).writing?.language).toBe('fr');
    expect(() => run(emptyBoard(), { op: 'updateWriting', patch: { language: 'klingon' as never } })).toThrow('Unknown language "klingon".');
  });
});

describe('tags and a date on a capsule (lot 6)', () => {
  it('stores clean tags, and no field when there are none', () => {
    let b = run(emptyBoard(), { op: 'addCapsule', capsule: { id: 'c-a', title: 'A', tags: [' #Lyon ', 'rents', 'LYON', ''] } }, add('c-b', 'B'));
    expect(b.capsules[0].tags).toEqual(['Lyon', 'rents']);
    expect(b.capsules[1]).not.toHaveProperty('tags');
    // No tags on a capsule without any changes nothing; removing them removes the field.
    expect(applyOp(b, { op: 'updateCapsule', id: 'c-b', patch: { tags: [] } }, ctx())).toBe(b);
    b = run(b, { op: 'updateCapsule', id: 'c-a', patch: { tags: 'housing, 2024' as never } });
    expect(b.capsules[0].tags).toEqual(['housing', '2024']);
    expect(b.capsules[0].history.at(-1)?.note).toBe('Edited tags');
    b = run(b, { op: 'updateCapsule', id: 'c-a', patch: { tags: [] } });
    expect(b.capsules[0]).not.toHaveProperty('tags');
    expect(() => run(b, { op: 'updateCapsule', id: 'c-a', patch: { tags: ['x'.repeat(41)] } })).toThrow(/at most 40 characters/);
    expect(() => run(b, { op: 'updateCapsule', id: 'c-a', patch: { tags: Array.from({ length: 21 }, (_, i) => `t${i}`) } })).toThrow('A capsule has at most 20 tags.');
  });

  it('stores a year, a month or a day, and refuses anything else', () => {
    let b = run(emptyBoard(), { op: 'addCapsule', capsule: { id: 'c-a', title: 'A', date: '2019-05' } });
    expect(b.capsules[0].date).toBe('2019-05');
    for (const ok of ['1789', '2024-02-29', '2019-12-31']) expect(run(b, { op: 'updateCapsule', id: 'c-a', patch: { date: ok } }).capsules[0].date).toBe(ok);
    for (const bad of ['2023-02-29', '2019-13', '19', '2019/05/14', 'May 2019']) {
      expect(() => run(b, { op: 'updateCapsule', id: 'c-a', patch: { date: bad } })).toThrow(OpError);
    }
    b = run(b, { op: 'updateCapsule', id: 'c-a', patch: { date: '' } });
    expect(b.capsules[0]).not.toHaveProperty('date');
  });

  // Lot 36: sections moved anywhere, and how a section shows in the piece.
  it('moves a topic in front of another, or to the end, and keeps Unsorted first (lot 36)', () => {
    let b = emptyBoard([{ id: 't-a', title: 'A' }, { id: 't-b', title: 'B' }, { id: 't-c', title: 'Abstract' }]);
    b = run(b, normalizeOp({ op: 'moveTopic', id: 't-c', before: 't-a' }));
    expect(b.topics.map((t) => t.id)).toEqual([INBOX, 't-c', 't-a', 't-b']);
    b = run(b, normalizeOp({ op: 'moveTopic', id: 't-c', before: null }));
    expect(b.topics.map((t) => t.id)).toEqual([INBOX, 't-a', 't-b', 't-c']);
    // In front of the topic it already precedes, or of itself: nothing changes.
    expect(applyOp(b, { op: 'moveTopic', id: 't-a', before: 't-b' }, ctx())).toBe(b);
    expect(applyOp(b, { op: 'moveTopic', id: 't-c', before: null }, ctx())).toBe(b);
    expect(() => applyOp(b, { op: 'moveTopic', id: 't-a', before: INBOX }, ctx())).toThrow(/Unsorted stays first/);
    expect(() => applyOp(b, { op: 'moveTopic', id: 't-a', before: 't-zz' }, ctx())).toThrow(/no longer exists/);
    expect(applyOp(b, { op: 'moveTopic', id: INBOX, before: null }, ctx())).toBe(b);
    // A change logged before lot 36 still reads as one place.
    expect(normalizeOp({ op: 'moveTopic', id: 't-a', dir: -1 })).toEqual({ op: 'moveTopic', id: 't-a', dir: -1 });
  });

  it('sets a topic’s title in the piece, a hidden heading and a new page, leaving no trace when unset (lot 36)', () => {
    let b = emptyBoard([{ id: 't-a', title: 'Numbers: participation' }]);
    b = run(b, { op: 'updateTopic', id: 't-a', patch: { heading: '  Who takes part ', hideHeading: true, newPage: true } });
    expect(b.topics[1]).toEqual({ id: 't-a', title: 'Numbers: participation', blurb: '', heading: 'Who takes part', hideHeading: true, newPage: true });
    expect(applyOp(b, { op: 'updateTopic', id: 't-a', patch: { newPage: true } }, ctx())).toBe(b);
    b = run(b, { op: 'updateTopic', id: 't-a', patch: { heading: '', hideHeading: false, newPage: false } });
    expect(b.topics[1]).toEqual({ id: 't-a', title: 'Numbers: participation', blurb: '' });
    expect(() => applyOp(b, { op: 'updateTopic', id: 't-a', patch: { newPage: 'yes' as unknown as boolean } }, ctx())).toThrow(/true or false/);
    expect(() => applyOp(b, { op: 'updateTopic', id: INBOX, patch: { newPage: true } }, ctx())).toThrow(/not part of the piece/);
  });

  it('keeps a capsule’s caption and connector, and its figure kept with its text and wrapped (lot 36)', () => {
    let b = run(emptyBoard(), { op: 'addCapsule', capsule: { id: 'c-a', title: 'A', caption: 'Who answered', connector: 'So', display: { keep: true, wrap: true, align: 'right' } } });
    expect(b.capsules[0]).toMatchObject({ caption: 'Who answered', connector: 'So', display: { keep: true, wrap: true, align: 'right' } });
    b = run(b, { op: 'updateCapsule', id: 'c-a', patch: { caption: '', connector: '', display: { wrap: false } } });
    expect(b.capsules[0]).not.toHaveProperty('caption');
    expect(b.capsules[0]).not.toHaveProperty('connector');
    expect(b.capsules[0]).not.toHaveProperty('display');
    expect(() => run(b, { op: 'updateCapsule', id: 'c-a', patch: { display: { float: true } as never } })).toThrow(/keep, wrap and space/);
  });

  it('keeps the front matter in the writing settings, an emptied one leaving no trace (lot 36)', () => {
    let b = run(emptyBoard(), { op: 'updateWriting', patch: { subtitle: ' A  study ', authors: 'Ada', abstract: 'We *asked*.\n\nTwice.' } });
    // Lot 37: the authors are a list; a line of text is read as one author.
    expect(b.writing).toMatchObject({ subtitle: 'A study', authors: [{ name: 'Ada' }], abstract: 'We *asked*.\n\nTwice.' });
    expect(applyOp(b, { op: 'updateWriting', patch: { authors: 'Ada' } }, ctx())).toBe(b);
    b = run(b, { op: 'updateWriting', patch: { subtitle: '' } });
    expect(b.writing).not.toHaveProperty('subtitle');
    expect(() => run(b, { op: 'updateWriting', patch: { abstract: 'x'.repeat(5001) } })).toThrow(/at most 5000/);
  });
});
