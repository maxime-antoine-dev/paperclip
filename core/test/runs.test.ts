// Lot 30: what an AI app changed in one call, undone later from the activity, keeping what
// someone changed again since; and the warnings the app is told after its changes.
import { describe, expect, it } from 'vitest';
import { boardOutline, changeWarnings } from '../src/ai.ts';
import { emptyBoard, type Actor, type Board } from '../src/model.ts';
import { applyOp, type Op } from '../src/ops.ts';
import { runShot, undoRun } from '../src/runs.ts';
import { layoutOf } from '../src/layout.ts';
import { writingOf } from '../src/writing.ts';

const me: Actor = { kind: 'user', id: 'u1', name: 'Me' };
const app: Actor = { kind: 'ai', id: 'app:c1', name: 'ChatGPT' };
let clock = 0;
const run = (b: Board, by: Actor, ...ops: Op[]) => ops.reduce((acc, op) => applyOp(acc, op, { at: new Date(Date.UTC(2026, 11, 3, 9, 0, clock++)).toISOString(), by }), b);

/** A call of the app: the board after it, and what undoes it, kept through JSON as the API keeps it. */
function call(b: Board, ...ops: Op[]) {
  const after = run(b, app, ...ops);
  return { after, shot: JSON.parse(JSON.stringify(runShot(b, after, ops))) as ReturnType<typeof runShot> };
}

/** What a person sees: topics in order, capsules by topic with their fields, the trash, the writing. */
function seen(b: Board) {
  return {
    topics: b.topics.map((t) => `${t.id}:${t.title}:${t.blurb}`),
    capsules: b.topics.map((t) => b.capsules.filter((c) => c.topic === t.id).sort((x, y) => x.order - y.order)
      .map(({ history: _h, updatedAt: _u, order: _o, createdAt: _c, origin: _r, ...rest }) => rest)),
    trash: b.trash.map((c) => c.id),
    // As it reads: a board with no settings and one with the defaults are the same.
    writing: { ...writingOf(b), layout: layoutOf(writingOf(b)) },
  };
}

const base = () => run(emptyBoard(), me,
  { op: 'addTopic', topic: { id: 'hook', title: 'The hook' } },
  { op: 'addTopic', topic: { id: 'context', title: 'Context' } },
  { op: 'addCapsule', capsule: { id: 'c-1', topic: 'hook', title: 'A quote', type: 'quote', source: 'Arendt 1958' } },
  { op: 'addCapsule', capsule: { id: 'c-2', topic: 'hook', title: 'An idea', type: 'idea' } },
  { op: 'addCapsule', capsule: { id: 'c-3', topic: 'context', title: 'A study', type: 'study', source: 'Kahneman' } },
);

describe('undoing an AI app\'s call (lot 30)', () => {
  it('puts back everything it did when nobody touched it since', () => {
    const b = base();
    const { after, shot } = call(b,
      { op: 'addCapsule', capsule: { id: 'n-1', topic: 'context', title: 'New', text: 'Some words.' } },
      { op: 'updateCapsule', id: 'c-1', patch: { title: 'A better quote', text: 'Written.' } },
      { op: 'moveCapsule', id: 'c-2', topic: 'context', before: null },
      { op: 'deleteCapsule', id: 'c-3' },
      { op: 'addTopic', topic: { id: 'end', title: 'The end' } },
      { op: 'updateTopic', id: 'hook', patch: { title: 'Opening' } },
      { op: 'updateWriting', patch: { style: 'Short sentences.', layout: { styles: { h1: { size: 20 } }, page: { numbers: { place: 'bottom-right' } } } } },
    );
    const { ops, kept } = undoRun(after, shot);
    expect(kept).toBe(0);
    const back = run(after, me, ...ops);
    expect(seen(back)).toEqual({ ...seen(b), trash: ['n-1'] });
  });

  it('keeps what someone changed again since, and counts it', () => {
    const b = base();
    const { after, shot } = call(b,
      { op: 'updateCapsule', id: 'c-1', patch: { title: 'A better quote', detail: 'More.' } },
      { op: 'addCapsule', capsule: { id: 'n-1', topic: 'context', title: 'New' } },
    );
    // The person changed the title the app wrote, and the capsule the app added.
    const later = run(after, me,
      { op: 'updateCapsule', id: 'c-1', patch: { title: 'My own title' } },
      { op: 'updateCapsule', id: 'n-1', patch: { detail: 'Mine now.' } },
    );
    const { ops, kept } = undoRun(later, shot);
    expect(kept).toBe(2);
    const back = run(later, me, ...ops);
    const c1 = back.capsules.find((c) => c.id === 'c-1')!;
    expect(c1.title).toBe('My own title');
    expect(c1.detail).toBe('');
    expect(back.capsules.some((c) => c.id === 'n-1')).toBe(true);
  });

  it('puts the text back without marking the capsule written, and keeps its status as it is', () => {
    const b = run(base(), me, { op: 'updateCapsule', id: 'c-2', patch: { status: 'progress' } });
    const { after, shot } = call(b, { op: 'updateCapsule', id: 'c-2', patch: { text: 'Drafted by the app.' } });
    expect(after.capsules.find((c) => c.id === 'c-2')!.status).toBe('written');
    const back = run(after, me, ...undoRun(after, shot).ops);
    const c2 = back.capsules.find((c) => c.id === 'c-2')!;
    expect(c2.text ?? '').toBe('');
    expect(c2.status).toBe('progress');
  });

  it('brings a deleted capsule back where it was, unless it left the trash since', () => {
    const b = base();
    const { after, shot } = call(b, { op: 'deleteCapsule', id: 'c-1' });
    const back = run(after, me, ...undoRun(after, shot).ops);
    expect(back.capsules.filter((c) => c.topic === 'hook').sort((x, y) => x.order - y.order).map((c) => c.id)).toEqual(['c-1', 'c-2']);
    const restored = run(after, me, { op: 'restoreCapsule', id: 'c-1' });
    expect(undoRun(restored, shot)).toEqual({ ops: [], kept: 1 });
  });

  it('brings back a topic the call emptied and deleted, with the capsules it moved out of it', () => {
    const b = base();
    const { after, shot } = call(b,
      { op: 'moveCapsule', id: 'c-1', topic: 'context', before: null },
      { op: 'moveCapsule', id: 'c-2', topic: 'context', before: null },
      { op: 'deleteTopic', id: 'hook' },
    );
    const { ops, kept } = undoRun(after, shot);
    expect(kept).toBe(0);
    expect(seen(run(after, me, ...ops))).toEqual(seen(b));
  });

  it('undoes nothing twice: the same call undone again finds the board as it is', () => {
    const b = base();
    const { after, shot } = call(b, { op: 'updateTopic', id: 'context', patch: { blurb: 'Why it matters.' } });
    const back = run(after, me, ...undoRun(after, shot).ops);
    expect(undoRun(back, shot)).toEqual({ ops: [], kept: 1 });
  });
});

describe('what an app is told after its changes (lot 30)', () => {
  it('names what the changes leave inconsistent on the capsules they touched, never others', () => {
    const b = run(base(), me, { op: 'addCapsule', capsule: { id: 'c-old', topic: 'hook', title: 'Old', type: 'quote', status: 'written' } });
    const ops: Op[] = [
      { op: 'addCapsule', capsule: { id: 'c-w', topic: 'context', title: 'Done?', status: 'written' } },
      { op: 'addCapsule', capsule: { id: 'c-q', topic: 'inbox', title: 'Unsourced quote', type: 'quote' } },
      { op: 'addCapsule', capsule: { id: 'c-p', topic: 'context', title: 'A photo', type: 'picture' } },
      { op: 'addCapsule', capsule: { id: 'c-f', topic: 'context', title: 'My graph', type: 'figure', locator: 'p. 4' } },
    ];
    const warnings = changeWarnings(run(b, app, ...ops), ops);
    expect(warnings).toEqual([
      '“Done?” (c-w) is marked written but has no text: give it its text, or another status.',
      '“Unsourced quote” (c-q) cites no source: find it with search_library or add it with add_source, then set sourceId.',
      '“Unsourced quote” (c-q) is in the inbox, which is not part of the piece: move it to a topic.',
      '“A photo” (c-p) has no picture yet: add_image puts one on.',
      '“My graph” (c-f) has no chart or picture yet: make_chart or add_image.',
      '“My graph” (c-f) gives a page or place but no source.',
    ]);
  });

  it('marks them in the outline an AI reads', () => {
    const b = run(base(), me, { op: 'addCapsule', capsule: { id: 'c-w', topic: 'context', title: 'Done?', status: 'written' } });
    expect(boardOutline(b, new Map()).text).toContain('- c-w [Idea or question · Written · warning: marked written, no text] Done?');
  });
});
