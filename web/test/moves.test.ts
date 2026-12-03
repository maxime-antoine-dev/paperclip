// Moving a capsule on the board with the keyboard (lot 13): each move is one core operation,
// and what is read out matches where the operation puts the capsule.

import { describe, expect, it } from 'vitest';
import { applyOp, type Op } from '@paperclip/core/ops';
import { emptyBoard, INBOX, type Actor, type Board } from '@paperclip/core/model';
import { moveOnBoard, placeOf, type BoardMove } from '../src/board/moves.ts';

const me: Actor = { kind: 'user', id: 'u1', name: 'Me' };
const ctx = { at: '2026-12-03T10:00:00.000Z', by: me };
const run = (b: Board, ...ops: Op[]) => ops.reduce((acc, op) => applyOp(acc, op, ctx), b);
// Capsules are named by a letter here; their ids are `c-<letter>`.
const add = (id: string, topic: string): Op => ({ op: 'addCapsule', capsule: { id: `c-${id}`, title: id.toUpperCase(), topic, before: null } });
const column = (b: Board, topic: string) => b.capsules.filter((c) => c.topic === topic).sort((x, y) => x.order - y.order).map((c) => c.id.slice(2));

// Unsorted: a, b, c. Hook: d, e. Context: empty.
const board = run(emptyBoard([{ id: 'hook', title: 'Hook' }, { id: 'context', title: 'Context' }]),
  add('a', INBOX), add('b', INBOX), add('c', INBOX), add('d', 'hook'), add('e', 'hook'));

function move(b: Board, letter: string, dir: BoardMove) {
  const id = `c-${letter}`;
  const op = moveOnBoard(b, id, dir);
  if (!op) return null;
  const place = placeOf(b, op);
  const after = run(b, op);
  // What is read out is where the capsule really is once moved.
  expect(column(after, op.topic).indexOf(letter) + 1).toBe(place.n);
  expect(column(after, op.topic)).toHaveLength(place.total);
  return { after, place };
}

describe('moving a capsule with the keyboard', () => {
  it('moves up and down its topic, and not past either end', () => {
    expect(column(move(board, 'b', 'up')!.after, INBOX)).toEqual(['b', 'a', 'c']);
    expect(column(move(board, 'b', 'down')!.after, INBOX)).toEqual(['a', 'c', 'b']);
    expect(column(move(board, 'a', 'down')!.after, INBOX)).toEqual(['b', 'a', 'c']);
    expect(move(board, 'a', 'up')).toBeNull();
    expect(move(board, 'c', 'down')).toBeNull();
  });

  it('moves to the topic beside it, keeping its place when it can', () => {
    const r = move(board, 'b', 'right')!;
    expect(column(r.after, 'hook')).toEqual(['d', 'b', 'e']);
    expect(r.place).toEqual({ topic: 'Hook', n: 2, total: 3 });
    // Past the end of a shorter topic, it goes last; into an empty one, first.
    expect(column(move(board, 'c', 'right')!.after, 'hook')).toEqual(['d', 'e', 'c']);
    expect(move(board, 'e', 'right')!.place).toEqual({ topic: 'Context', n: 1, total: 1 });
    expect(column(move(board, 'd', 'left')!.after, INBOX)).toEqual(['d', 'a', 'b', 'c']);
  });

  it('stops at the first and last topics, and at a capsule that is gone', () => {
    expect(move(board, 'a', 'left')).toBeNull();
    const last = run(board, { op: 'moveCapsule', id: 'c-a', topic: 'context', before: null });
    expect(move(last, 'a', 'right')).toBeNull();
    expect(moveOnBoard(board, 'c-gone', 'up')).toBeNull();
  });
});
