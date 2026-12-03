// Moving a capsule on the board with the keyboard (lot 13): up and down its topic, or to the
// topic beside it, where it keeps its place as far as that topic allows. Unsorted is a topic
// like the others here (Write mode's moves in `write/moves.ts` leave it out of the piece).

import { byOrder, type Board } from '@paperclip/core/model';
import type { Op } from '@paperclip/core/ops';

export type BoardMove = 'up' | 'down' | 'left' | 'right';

const inTopic = (board: Board, topic: string) => board.capsules.filter((c) => c.topic === topic).sort(byOrder);

/** The change that moves a capsule one step, or null when it cannot go that way. */
export function moveOnBoard(board: Board, id: string, dir: BoardMove): Extract<Op, { op: 'moveCapsule' }> | null {
  const c = board.capsules.find((x) => x.id === id);
  if (!c) return null;
  const list = inTopic(board, c.topic);
  const i = list.findIndex((x) => x.id === id);
  if (dir === 'up') return i > 0 ? { op: 'moveCapsule', id, topic: c.topic, before: list[i - 1].id } : null;
  if (dir === 'down') return i < list.length - 1 ? { op: 'moveCapsule', id, topic: c.topic, before: list[i + 2]?.id ?? null } : null;
  const ti = board.topics.findIndex((x) => x.id === c.topic);
  const to = board.topics[ti + (dir === 'left' ? -1 : 1)];
  if (ti < 0 || !to) return null;
  return { op: 'moveCapsule', id, topic: to.id, before: inTopic(board, to.id)[i]?.id ?? null };
}

/** Where a move puts the capsule, before it is applied: its topic, its place and how many are there. */
export function placeOf(board: Board, move: Extract<Op, { op: 'moveCapsule' }>): { topic: string; n: number; total: number } {
  const others = inTopic(board, move.topic).filter((c) => c.id !== move.id);
  const at = move.before ? others.findIndex((c) => c.id === move.before) : -1;
  const topic = board.topics.find((x) => x.id === move.topic)?.title ?? '';
  return { topic, n: (at < 0 ? others.length : at) + 1, total: others.length + 1 };
}

/** The keys that move a capsule, as shown beside **Move up** and **Move down**. */
export const MOVE_KEYS = typeof navigator !== 'undefined' && /Mac|iPhone|iPad|iPod/.test(navigator.platform || navigator.userAgent)
  ? { mac: true, up: '⌥↑', down: '⌥↓' } : { mac: false, up: 'Alt+↑', down: 'Alt+↓' };
