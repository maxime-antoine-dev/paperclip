import { describe, expect, it } from 'vitest';
import type { Chart } from '../src/charts.ts';
import { emptyBoard, type Actor, type Board } from '../src/model.ts';
import { writingOf } from '../src/writing.ts';
import { applyOp, type Op } from '../src/ops.ts';
import { capsuleMatches, parseQuery } from '../src/search.ts';
import { inverseOf } from '../src/undo.ts';

const me: Actor = { kind: 'user', id: 'u1', name: 'Me' };
let clock = 0;
const ctx = () => ({ at: new Date(Date.UTC(2026, 11, 2, 10, 0, clock++)).toISOString(), by: me });
const run = (b: Board, ...ops: Op[]) => ops.reduce((acc, op) => applyOp(acc, op, ctx()), b);

/** What a person sees of a board: topics in order, capsules by topic with their fields. Not history or times. */
function seen(b: Board) {
  return {
    topics: b.topics.map((t) => `${t.id}:${t.title}:${t.blurb}`),
    capsules: b.topics.map((t) => b.capsules.filter((c) => c.topic === t.id).sort((x, y) => x.order - y.order)
      .map(({ history: _h, updatedAt: _u, order: _o, createdAt: _c, origin: _r, ...rest }) => rest)),
    trash: b.trash.map((c) => c.id),
    writing: b.writing ?? null,
  };
}

/** Applies `op`, then its inverse, and expects the board as it was. Then redo, and as after. */
function roundTrip(b: Board, op: Op) {
  const after = applyOp(b, op, ctx());
  const undo = inverseOf(b, op, after);
  expect(undo.length).toBeGreaterThan(0);
  const back = run(after, ...undo);
  // The inverse of several changes: each one's inverse, the last change's first.
  const redo = undo.map((u, i) => {
    const prev = run(after, ...undo.slice(0, i));
    return inverseOf(prev, u, applyOp(prev, u, ctx()));
  }).reverse().flat();
  return { after, back, again: run(back, ...redo) };
}

const base = () => run(emptyBoard(),
  { op: 'addTopic', topic: { id: 't-1', title: 'One' } },
  { op: 'addTopic', topic: { id: 't-2', title: 'Two', blurb: 'b' } },
  { op: 'addCapsule', capsule: { id: 'c-a', title: 'A', topic: 't-1', tags: ['x'] } },
  { op: 'addCapsule', capsule: { id: 'c-b', title: 'B', topic: 't-1' } },
  { op: 'addCapsule', capsule: { id: 'c-c', title: 'C', topic: 't-1', status: 'ready' } },
);

describe('inverseOf (lot 6)', () => {
  const cases: [string, Op][] = [
    ['an edit, with fields that were absent', { op: 'updateCapsule', id: 'c-b', patch: { title: 'B2', tags: ['new'], date: '2020', detail: 'd' } }],
    ['an edit that removes a field', { op: 'updateCapsule', id: 'c-a', patch: { tags: [] } }],
    ['a request for the AI, in words (lot 31)', { op: 'updateCapsule', id: 'c-b', patch: { aiRequest: 'waiting', ask: 'Find a source.' } }],
    ['text that marks it written', { op: 'updateCapsule', id: 'c-c', patch: { text: 'Words.' } }],
    ['a chart, where there was none', { op: 'updateCapsule', id: 'c-b', patch: { chart: { kind: 'bar', x: 'c', y: ['v'] } as unknown as Chart } }],
    ['an AI request, where there was none', { op: 'updateCapsule', id: 'c-b', patch: { aiRequest: 'waiting' } }],
    ['a move within a topic', { op: 'moveCapsule', id: 'c-a', topic: 't-1', before: null }],
    ['a move to another topic', { op: 'moveCapsule', id: 'c-b', topic: 't-2', before: null }],
    ['a delete from the middle', { op: 'deleteCapsule', id: 'c-b' }],
    ['an add', { op: 'addCapsule', capsule: { id: 'c-d', title: 'D', topic: 't-2' } }],
    ['a topic renamed', { op: 'updateTopic', id: 't-2', patch: { title: 'Deux' } }],
    ['a topic moved', { op: 'moveTopic', id: 't-2', dir: -1 }],
    ['a topic added', { op: 'addTopic', topic: { id: 't-3', title: 'Three' } }],
    ['the writing settings', { op: 'updateWriting', patch: { language: 'fr', length: 900 } }],
  ];
  for (const [what, op] of cases) {
    it(`puts the board back after ${what}, and redo puts the change back`, () => {
      const b = base();
      const { after, back, again } = roundTrip(b, op);
      if (op.op === 'addCapsule') {
        // An undone add goes to the trash, where it can still be restored.
        expect(seen(back).capsules).toEqual(seen(b).capsules);
        expect(back.trash.map((c) => c.id)).toEqual(['c-d']);
        expect(seen(again).capsules).toEqual(seen(after).capsules);
        return;
      }
      if (op.op === 'updateWriting') {
        expect(back.writing).toEqual({ ...after.writing, language: 'en', length: null });
        return;
      }
      expect(seen(back)).toEqual(seen(b));
      expect(seen(again)).toEqual(seen(after));
    });
  }

  it('puts a deleted topic back where it was', () => {
    const b = run(base(), { op: 'addTopic', topic: { id: 't-3', title: 'Three' } }, { op: 'moveCapsule', id: 'c-a', topic: 't-1', before: null });
    const { back } = roundTrip(b, { op: 'deleteTopic', id: 't-2' });
    expect(back.topics.map((t) => t.id)).toEqual(b.topics.map((t) => t.id));
    expect(back.topics.find((t) => t.id === 't-2')?.blurb).toBe('b');
  });

  it('is nothing for a change that changed nothing', () => {
    const b = base();
    for (const op of [
      { op: 'updateCapsule', id: 'c-a', patch: { title: 'A' } },
      { op: 'updateTopic', id: 't-1', patch: { title: 'One' } },
    ] as Op[]) expect(inverseOf(b, op, applyOp(b, op, ctx()))).toEqual([]);
  });

  it('leaves a language a board never chose unchosen, when another setting is undone', () => {
    // A board from before lot 6 has writing settings without a language.
    const old: Board = { ...base(), writing: { preset: 'article', citations: 'notes', style: '', length: null } as never };
    const op: Op = { op: 'updateWriting', patch: { length: 900 } };
    const after = applyOp(old, op, ctx());
    expect(after.writing).not.toHaveProperty('language');
    const undo = inverseOf(old, op, after);
    expect(undo).toEqual([{ op: 'updateWriting', patch: { length: null } }]);
    expect(run(after, ...undo).writing).toEqual(old.writing);
    // Choosing one is undone to what the board read as: English.
    const fr = applyOp(old, { op: 'updateWriting', patch: { language: 'fr' } }, ctx());
    expect(writingOf(run(fr, ...inverseOf(old, { op: 'updateWriting', patch: { language: 'fr' } }, fr))).language).toBe('en');
  });

  it('takes a layout change back: what it added out, what it changed or reset back (lot 26)', () => {
    const b0 = base();
    const set: Op = { op: 'updateWriting', patch: { layout: { styles: { h1: { font: 'lora' } } } } };
    const b1 = applyOp(b0, set, ctx());
    // On a board with no layout, the undo takes the whole change out.
    expect(writingOf(run(b1, ...inverseOf(b0, set, b1))).layout).toBeUndefined();
    // On top of a layout: the added setting goes, the changed one comes back, a reset is undone.
    const change: Op = { op: 'updateWriting', patch: { layout: { styles: { h1: { font: 'eb-garamond' }, body: { size: 14 } }, page: { header: 'Ice' } } } };
    const b2 = applyOp(b1, change, ctx());
    expect(run(b2, ...inverseOf(b1, change, b2)).writing?.layout).toEqual(b1.writing?.layout);
    const reset: Op = { op: 'updateWriting', patch: { layout: { styles: { h1: null } } } };
    const b3 = applyOp(b2, reset, ctx());
    expect(writingOf(b3).layout).toEqual({ styles: { body: { size: 14 } }, page: { header: 'Ice' } });
    expect(run(b3, ...inverseOf(b2, reset, b3)).writing?.layout).toEqual(b2.writing?.layout);
  });

  it('may no longer apply once someone else changed the board, and says why', () => {
    const b = base();
    const op: Op = { op: 'updateCapsule', id: 'c-a', patch: { title: 'A2' } };
    const after = applyOp(b, op, ctx());
    const undo = inverseOf(b, op, after);
    const gone = run(after, { op: 'deleteCapsule', id: 'c-a' });
    expect(() => run(gone, ...undo)).toThrow('That capsule no longer exists.');
  });
});

describe('search (lot 6)', () => {
  const b = base();
  const a = b.capsules.find((c) => c.id === 'c-a')!;
  it('finds words anywhere and #tags among the tags, by their start', () => {
    expect(capsuleMatches(a, parseQuery('a'))).toBe(true);
    expect(capsuleMatches(a, parseQuery('#X'))).toBe(true);
    expect(capsuleMatches(a, parseQuery('#y'))).toBe(false);
    expect(capsuleMatches(a, parseQuery('nothing'))).toBe(false);
    expect(capsuleMatches(a, parseQuery('survey'), ['Rent survey'])).toBe(true);
    expect(parseQuery('  Rents  #Lyon # ')).toEqual({ words: ['rents', '#'], tags: ['lyon'] });
  });

  it('finds words and tags with or without their accents', () => {
    const fr = { ...a, title: 'Éléments de loyer', tags: ['Région'] };
    expect(capsuleMatches(fr, parseQuery('elements'))).toBe(true);
    expect(capsuleMatches(fr, parseQuery('ÉLÉMENTS #region'))).toBe(true);
    expect(capsuleMatches({ ...a, title: 'Elements' }, parseQuery('éléments'))).toBe(true);
  });
});

