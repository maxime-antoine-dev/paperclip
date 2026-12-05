// What an AI app changed in one call (lot 30), kept so the person can undo it later from the
// project's activity. Not the changes themselves: the capsules, topics and writing settings
// the call touched, as they were before it and as it left them. Undoing puts back what the
// call changed and is still as the call left it; what someone changed again since is kept,
// and counted. Deterministic, like ops.ts: the API computes it, and a test replays it.

import { layoutUndo } from './layout.ts';
import { byOrder, type Actor, type Board, type CapsuleFields } from './model.ts';
import { applyOp, OpError, type CapsulePatch, type Op } from './ops.ts';
import { writingOf, type Writing } from './writing.ts';

/** Every field a change can set (as undo.ts lists them), and what "none" is for those that may be absent. */
const FIELDS: (keyof CapsuleFields)[] = [
  'title', 'type', 'status', 'detail', 'source', 'link', 'ref', 'image', 'next', 'check', 'optional', 'aiRequest',
  'sourceId', 'locator', 'chart', 'text', 'tags', 'date', 'ask', 'display', 'caption', 'connector',
];
const NONE: Partial<Record<keyof CapsuleFields, unknown>> = { chart: null, aiRequest: null, optional: false, tags: [], sourceId: '', locator: '', text: '', date: '', ask: '', display: null, caption: '', connector: '' };
/** Fields a later lot adds are compared and put back too: they are read from the capsule as they are. */
const fieldsOf = (c: object): Record<string, unknown> => {
  const out: Record<string, unknown> = {};
  for (const [k, v] of Object.entries(c)) if (!SKIP.has(k)) out[k] = v;
  return out;
};
const SKIP: ReadonlySet<string> = new Set(['id', 'topic', 'order', 'origin', 'createdAt', 'updatedAt', 'history', 'deletedAt', 'deletedBy']);
/** What a topic's change may touch (lot 36 added the last three). */
const TOPIC_KEYS = ['title', 'blurb', 'heading', 'hideHeading', 'newPage'] as const;
const blank = (v: unknown) => (v == null || v === false || (Array.isArray(v) && v.length === 0) ? '' : v);
const same = (a: unknown, b: unknown) => JSON.stringify(blank(a)) === JSON.stringify(blank(b));

export type CapsuleShot = { fields: Record<string, unknown>; topic: string; next: string | null; trashed: boolean };
/** Lot 36 added `heading`, `hideHeading` and `newPage`; shots kept before it have none, which reads as unset. */
export type TopicShot = { title: string; blurb: string; index: number; heading?: string; hideHeading?: boolean; newPage?: boolean; /** The topic after it (lot 36); absent on shots kept before. */ next?: string | null };
type Pair<T> = { before: T | null; after: T | null };

/** What one call touched, before and after it. */
export type RunShot = {
  capsules: Record<string, Pair<CapsuleShot>>;
  topics: Record<string, Pair<TopicShot>>;
  writing: { before: Writing; after: Writing } | null;
};

function capsuleShot(board: Board, id: string): CapsuleShot | null {
  const c = board.capsules.find((x) => x.id === id);
  if (c) {
    const list = board.capsules.filter((x) => x.topic === c.topic).sort(byOrder);
    return { fields: fieldsOf(c), topic: c.topic, next: list[list.findIndex((x) => x.id === id) + 1]?.id ?? null, trashed: false };
  }
  const t = board.trash.find((x) => x.id === id);
  return t ? { fields: fieldsOf(t), topic: t.topic, next: null, trashed: true } : null;
}

function topicShot(board: Board, id: string): TopicShot | null {
  const index = board.topics.findIndex((t) => t.id === id);
  if (index < 0) return null;
  const t = board.topics[index];
  return {
    title: t.title, blurb: t.blurb, index, next: board.topics[index + 1]?.id ?? null,
    ...(t.heading ? { heading: t.heading } : {}), ...(t.hideHeading ? { hideHeading: true } : {}), ...(t.newPage ? { newPage: true } : {}),
  };
}

/** What `ops` touched, from the board before them and after them. */
export function runShot(before: Board, after: Board, ops: readonly Op[]): RunShot {
  const shot: RunShot = { capsules: {}, topics: {}, writing: null };
  for (const op of ops) {
    if (op.op === 'updateWriting') {
      shot.writing = { before: writingOf(before), after: writingOf(after) };
      continue;
    }
    const capsule = op.op === 'addCapsule' ? op.capsule.id : op.op.endsWith('Capsule') ? (op as { id: string }).id : null;
    if (capsule && !shot.capsules[capsule]) shot.capsules[capsule] = { before: capsuleShot(before, capsule), after: capsuleShot(after, capsule) };
    const topic = op.op === 'addTopic' ? op.topic.id : op.op.endsWith('Topic') ? (op as { id: string }).id : null;
    if (topic && !shot.topics[topic]) shot.topics[topic] = { before: topicShot(before, topic), after: topicShot(after, topic) };
  }
  return shot;
}

/** Who the check of an undo applies changes as: no one, it is only a dry run. */
const DRY: { at: string; by: Actor } = { at: '1970-01-01T00:00:00.000Z', by: { kind: 'user', id: 'undo', name: '' } };

/**
 * The changes that undo a run on the board as it is now, and how many of the run's changes
 * are kept because someone changed the same thing again since (or it is gone). Each change
 * is tried on the board first: one that no longer applies is left out, and counted as kept.
 */
export function undoRun(board: Board, run: RunShot): { ops: Op[]; kept: number } {
  const ops: Op[] = [];
  let kept = 0;
  let work = board;
  const tryOp = (op: Op): boolean => {
    try {
      const next = applyOp(work, op, DRY);
      if (next === work) return false;
      work = next;
      ops.push(op);
      return true;
    } catch (e) {
      if (!(e instanceof OpError)) throw e;
      return false;
    }
  };
  const keep = () => { kept += 1; };

  // The topics the run deleted come back first, at their place, so its capsules can go back into them.
  for (const [id, { before, after }] of Object.entries(run.topics)) {
    if (!before || after) continue;
    if (topicShot(work, id)) { keep(); continue; }
    if (!tryOp({ op: 'addTopic', topic: { id, title: before.title, blurb: before.blurb } })) { keep(); continue; }
    // Lot 36: and how it showed in the piece.
    const shows = { ...(before.heading ? { heading: before.heading } : {}), ...(before.hideHeading ? { hideHeading: true } : {}), ...(before.newPage ? { newPage: true } : {}) };
    if (Object.keys(shows).length) tryOp({ op: 'updateTopic', id, patch: shows });
    for (let i = work.topics.length - 1; i > before.index; i -= 1) tryOp({ op: 'moveTopic', id, dir: -1 });
  }

  for (const [id, { before, after }] of Object.entries(run.capsules)) {
    const now = capsuleShot(work, id);
    const unchanged = now !== null && after !== null && now.trashed === after.trashed
      && Object.keys({ ...now.fields, ...after.fields }).every((k) => same(now.fields[k], after.fields[k]));
    if (!before || before.trashed) {
      // Added (or brought back from the trash) by the run: it goes, if nobody touched it since.
      if (!after || after.trashed || !now || now.trashed) continue;
      if (!(unchanged && now.topic === after.topic && tryOp({ op: 'deleteCapsule', id }))) keep();
      continue;
    }
    if (!after || after.trashed) {
      // Deleted by the run: it comes back where it was, if it is still in the trash.
      if (now?.trashed) {
        if (tryOp({ op: 'restoreCapsule', id })) tryOp({ op: 'moveCapsule', id, topic: before.topic, before: before.next });
        else keep();
      } else if (now) keep();
      continue;
    }
    if (!now || now.trashed) { keep(); continue; }
    // Changed by the run: each field it changed goes back, if it is still as the run left it.
    const patch: Record<string, unknown> = {};
    for (const k of new Set([...FIELDS, ...Object.keys(before.fields), ...Object.keys(after.fields)])) {
      if (same(before.fields[k], after.fields[k])) continue;
      if (!same(now.fields[k], after.fields[k])) { keep(); continue; }
      patch[k] = before.fields[k] !== undefined ? before.fields[k] : k in NONE ? NONE[k as keyof CapsuleFields] : '';
    }
    // Putting the text back must not mark it written (undo.ts): the status goes with it.
    if ('text' in patch && !('status' in patch)) patch.status = now.fields.status;
    if (Object.keys(patch).length && !tryOp({ op: 'updateCapsule', id, patch: patch as CapsulePatch })) keep();
    // Moved by the run: back where it was, if it is still where the run put it.
    if (before.topic !== after.topic || before.next !== after.next) {
      const moved = before.topic !== after.topic ? now.topic === after.topic : now.topic === after.topic && now.next === after.next;
      if (!moved || !tryOp({ op: 'moveCapsule', id, topic: before.topic, before: before.next })) keep();
    }
  }

  // Then the topics it added (empty once their capsules are undone) and those it changed.
  // Moves back are collected, all checked against the board as it is now, then made.
  const moves: { id: string; before: TopicShot; after: TopicShot }[] = [];
  for (const [id, { before, after }] of Object.entries(run.topics)) {
    const now = topicShot(work, id);
    if (!before) {
      // Added by the run: it goes if it is as the run left it and empty (its capsules undone above).
      if (!after || !now) continue;
      if (TOPIC_KEYS.every((k) => same(now[k], after[k]))) { if (!tryOp({ op: 'deleteTopic', id })) keep(); } else keep();
      continue;
    }
    if (!after) continue;
    if (!now) { keep(); continue; }
    const patch: Record<string, unknown> = {};
    for (const k of TOPIC_KEYS) {
      if (same(before[k], after[k])) continue;
      if (same(now[k], after[k])) patch[k] = before[k] ?? (k === 'heading' ? '' : false); else keep();
    }
    if (Object.keys(patch).length && !tryOp({ op: 'updateTopic', id, patch })) keep();
    if (before.index !== after.index) {
      if (now.index !== after.index) { keep(); continue; }
      moves.push({ id, before, after });
    }
  }
  // Lot 36: each goes back in front of the topic that followed it, the last first, so one put
  // back never moves another out of its place. Shots from before lot 36 step back by index.
  moves.sort((a, b) => b.before.index - a.before.index);
  for (const m of moves) {
    if (m.before.next !== undefined && (m.before.next === null || topicShot(work, m.before.next))) {
      tryOp({ op: 'moveTopic', id: m.id, before: m.before.next });
      continue;
    }
    const dir = m.before.index < m.after.index ? -1 : 1;
    for (let i = 0; i < Math.abs(m.after.index - m.before.index); i += 1) tryOp({ op: 'moveTopic', id: m.id, dir });
  }

  if (run.writing) {
    const { before, after } = run.writing;
    const now = writingOf(work);
    const patch: Partial<Record<keyof Writing, unknown>> = {};
    for (const k of ['preset', 'citations', 'style', 'length', 'language', 'subtitle', 'authors', 'abstract'] as const) {
      if (same(before[k], after[k])) continue;
      if (same(now[k], after[k])) patch[k] = before[k] ?? ''; else keep();
    }
    if (JSON.stringify(before.layout ?? null) !== JSON.stringify(after.layout ?? null)) {
      const back = JSON.stringify(now.layout ?? null) === JSON.stringify(after.layout ?? null) ? layoutUndo(before.layout, after.layout) : null;
      if (back) patch.layout = back; else keep();
    }
    if (Object.keys(patch).length && !tryOp({ op: 'updateWriting', patch: patch as Partial<Writing> })) keep();
  }
  return { ops, kept };
}
