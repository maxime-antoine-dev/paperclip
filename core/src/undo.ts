// Undo (lot 6): the changes that put a board back as it was before a change. They are
// ordinary changes, so an undo syncs, is logged and merges like any other. They are
// computed from the board before and after the change, with no clock and no new id, so
// the same change undoes the same way everywhere (like applyOp).

import { layoutUndo } from './layout.ts';
import { byOrder, type Board, type Capsule, type CapsuleFields, type TopicPatch } from './model.ts';
import type { CapsulePatch, Op } from './ops.ts';
import { FRONT_KEYS, writingOf } from './writing.ts';

/** Every field a change can set, and what "none" is for the ones that may be absent. */
const FIELDS: (keyof CapsuleFields)[] = [
  'title', 'type', 'status', 'detail', 'source', 'link', 'ref', 'image', 'next', 'check', 'optional', 'aiRequest',
  'sourceId', 'locator', 'chart', 'text', 'tags', 'date', 'ask', 'display', 'caption', 'connector',
];
const NONE: Partial<Record<keyof CapsuleFields, unknown>> = { chart: null, aiRequest: null, optional: false, tags: [], sourceId: '', locator: '', text: '', date: '', ask: '', display: null, caption: '', connector: '' };
const blank = (v: unknown) => (v == null || (Array.isArray(v) && v.length === 0) ? '' : v);

/** The capsule after `id` in its topic, which a move or a restore puts it back before. */
function nextOf(board: Board, c: Capsule): string | null {
  const list = board.capsules.filter((x) => x.topic === c.topic).sort(byOrder);
  return list[list.findIndex((x) => x.id === c.id) + 1]?.id ?? null;
}

/**
 * The changes that undo `op`, given the board before and after it. Empty when `op` changed
 * nothing. Applying them may fail later, if someone else changed the board meanwhile (the
 * capsule was deleted, the topic has capsules again): the undo is then dropped.
 */
export function inverseOf(before: Board, op: Op, after: Board): Op[] {
  if (before === after) return [];
  switch (op.op) {
    case 'addCapsule':
      return [{ op: 'deleteCapsule', id: op.capsule.id }];
    case 'updateCapsule': {
      const was = before.capsules.find((c) => c.id === op.id);
      const now = after.capsules.find((c) => c.id === op.id);
      if (!was || !now) return [];
      const patch: Record<string, unknown> = {};
      for (const k of FIELDS) {
        // A field it did not have goes back to that field's "none" (null for a chart or an AI request).
        if (JSON.stringify(blank(was[k])) !== JSON.stringify(blank(now[k]))) patch[k] = was[k] !== undefined ? was[k] : k in NONE ? NONE[k] : '';
      }
      // Text and status go back together: putting the text back must not mark it written.
      if ('text' in patch) patch.status = was.status;
      return Object.keys(patch).length ? [{ op: 'updateCapsule', id: op.id, patch: patch as CapsulePatch }] : [];
    }
    case 'moveCapsule': {
      const was = before.capsules.find((c) => c.id === op.id);
      return was ? [{ op: 'moveCapsule', id: op.id, topic: was.topic, before: nextOf(before, was) }] : [];
    }
    case 'deleteCapsule': {
      const was = before.capsules.find((c) => c.id === op.id);
      return was ? [{ op: 'restoreCapsule', id: op.id }, { op: 'moveCapsule', id: op.id, topic: was.topic, before: nextOf(before, was) }] : [];
    }
    case 'restoreCapsule':
      return [{ op: 'deleteCapsule', id: op.id }];
    case 'addTopic':
      return [{ op: 'deleteTopic', id: op.topic.id }];
    case 'updateTopic': {
      const was = before.topics.find((t) => t.id === op.id);
      const now = after.topics.find((t) => t.id === op.id);
      if (!was || !now) return [];
      const patch: TopicPatch = {};
      if (was.title !== now.title) patch.title = was.title;
      if (was.blurb !== now.blurb) patch.blurb = was.blurb;
      // Lot 36: a topic's title in the piece, hidden heading and new page.
      if ((was.heading ?? '') !== (now.heading ?? '')) patch.heading = was.heading ?? '';
      if (Boolean(was.hideHeading) !== Boolean(now.hideHeading)) patch.hideHeading = Boolean(was.hideHeading);
      if (Boolean(was.newPage) !== Boolean(now.newPage)) patch.newPage = Boolean(was.newPage);
      return Object.keys(patch).length ? [{ op: 'updateTopic', id: op.id, patch }] : [];
    }
    case 'moveTopic': {
      if (op.dir != null) return [{ op: 'moveTopic', id: op.id, dir: op.dir < 0 ? 1 : -1 }];
      // Lot 36: back in front of the topic that followed it.
      const at = before.topics.findIndex((t) => t.id === op.id);
      return at < 0 ? [] : [{ op: 'moveTopic', id: op.id, before: before.topics[at + 1]?.id ?? null }];
    }
    case 'deleteTopic': {
      const at = before.topics.findIndex((t) => t.id === op.id);
      if (at < 0) return [];
      const t = before.topics[at];
      // Added back at the end, then moved up to where it was.
      const up = before.topics.length - 1 - at;
      // Lot 36: and how it showed in the piece.
      const shows: TopicPatch = { ...(t.heading ? { heading: t.heading } : {}), ...(t.hideHeading ? { hideHeading: true } : {}), ...(t.newPage ? { newPage: true } : {}) };
      return [
        { op: 'addTopic', topic: { id: t.id, title: t.title, blurb: t.blurb } },
        ...(Object.keys(shows).length ? [{ op: 'updateTopic' as const, id: t.id, patch: shows }] : []),
        ...Array.from({ length: up }, () => ({ op: 'moveTopic' as const, id: t.id, dir: -1 as const })),
      ];
    }
    case 'updateWriting': {
      // Only the settings that changed, so one a board never chose (its language, before
      // lot 6) stays unchosen when something else is undone.
      const was = writingOf(before);
      const now = writingOf(after);
      const patch: Record<string, unknown> = {};
      for (const k of Object.keys(was) as (keyof typeof was)[]) if (k !== 'layout' && !(FRONT_KEYS as readonly string[]).includes(k) && was[k] !== now[k]) patch[k] = was[k];
      // Lot 36: the front matter, which a board may not have had (an unset one goes back to '').
      // Lot 37: the authors are a list, compared as written.
      for (const k of FRONT_KEYS) if (JSON.stringify(was[k] ?? '') !== JSON.stringify(now[k] ?? '')) patch[k] = was[k] ?? '';
      // Lot 26: a layout change is merged into what the board keeps, so its undo takes out what
      // it added and puts back what it changed.
      const layout = layoutUndo(was.layout, now.layout);
      if (layout) patch.layout = layout;
      return Object.keys(patch).length ? [{ op: 'updateWriting', patch }] : [];
    }
  }
}
