// Moving blocks in redact mode (lot 4): a block moves with its capsule, by one place or to
// where it is dropped, across sections too. Unsorted is not part of the piece.

import { INBOX, byOrder, type Board } from '@paperclip/core/model';
import type { Op } from '@paperclip/core/ops';

const inTopic = (board: Board, topic: string) => board.capsules.filter((c) => c.topic === topic).sort(byOrder);

/** The change that moves a capsule one place up or down the piece, or null at either end. */
export function moveBy(board: Board, id: string, dir: -1 | 1): Op | null {
  const c = board.capsules.find((x) => x.id === id);
  if (!c) return null;
  const topics = board.topics.filter((t) => t.id !== INBOX);
  const list = inTopic(board, c.topic);
  const i = list.findIndex((x) => x.id === id);
  const ti = topics.findIndex((t) => t.id === c.topic);
  if (dir < 0) {
    if (i > 0) return { op: 'moveCapsule', id, topic: c.topic, before: list[i - 1].id };
    return ti > 0 ? { op: 'moveCapsule', id, topic: topics[ti - 1].id, before: null } : null;
  }
  if (i < list.length - 1) return { op: 'moveCapsule', id, topic: c.topic, before: list[i + 2]?.id ?? null };
  if (ti < 0 || ti >= topics.length - 1) return null;
  const next = topics[ti + 1].id;
  return { op: 'moveCapsule', id, topic: next, before: inTopic(board, next)[0]?.id ?? null };
}

/** The type a dragged block carries, so a drop knows it is a capsule and not a file. */
export const CAPSULE_DRAG = 'application/x-paperclip-capsule';

export const isCapsuleDrag = (dt: DataTransfer | null) => Boolean(dt && [...dt.types].includes(CAPSULE_DRAG));
