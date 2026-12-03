// Lot 32: the piece as Markdown, shared by the Markdown export and AI apps' read_piece.
import { describe, expect, it } from 'vitest';
import { emptyBoard, type Actor, type Board } from '../src/model.ts';
import { applyOp, type Op } from '../src/ops.ts';
import { pieceMarkdown } from '../src/piece-markdown.ts';
import { assemblePiece, defaultWriting, type CiteSource } from '../src/writing.ts';

const me: Actor = { kind: 'user', id: 'u1', name: 'Me' };
const run = (b: Board, ...ops: Op[]) => ops.reduce((acc, op, i) => applyOp(acc, op, { at: new Date(Date.UTC(2026, 11, 3, 9, i)).toISOString(), by: me }), b);
const arendt: CiteSource = { id: 'src_a', kind: 'book', title: 'The Human Condition', authors: ['Hannah Arendt'], year: 1958, publishedIn: '', publisher: 'University of Chicago Press', doi: '', url: '', pages: '', accessed: '' };

const board = () => run(emptyBoard([{ id: 'hook', title: 'The hook', blurb: '' }, { id: 'context', title: 'Context', blurb: '' }], defaultWriting('article')),
  { op: 'addCapsule', capsule: { id: 'c-1', topic: 'hook', title: 'Opening', text: 'Chess^[A game.] starts here.' } },
  { op: 'addCapsule', capsule: { id: 'c-2', topic: 'context', title: 'Arendt', text: 'Action is *plural*.', sourceId: 'src_a', locator: 'p. 7' } },
  { op: 'addCapsule', capsule: { id: 'c-3', topic: 'context', title: 'A photo', image: 'file:f_1' } },
);

describe('the piece as Markdown (lot 32)', () => {
  const piece = () => assemblePiece(board(), new Map([['src_a', arendt]]));
  const words = (b: { capsule: { id: string; title: string }; figure: unknown }) => (b.figure ? `*[A picture: ${b.capsule.title}]*` : null);

  it('writes the whole piece: title, sections, figures as the caller says, citations and notes', () => {
    expect(pieceMarkdown(piece(), 'The *gap*', words)).toBe([
      '# The \\*gap\\*',
      '## The hook', 'Chess[^1] starts here.',
      '## Context', 'Action is *plural*.[^2]', '*[A picture: A photo]*',
      '[^1]: A game.\n[^2]: Hannah Arendt, *The Human Condition*, University of Chicago Press, 1958, p. 7.',
    ].join('\n\n') + '\n');
  });

  it('writes one section with only its notes, each block after its capsule, for an AI app', () => {
    expect(pieceMarkdown(piece(), 'Title', words, { section: 'context', capsuleIds: true })).toBe([
      '## Context', '<!-- capsule c-2 -->', 'Action is *plural*.[^2]', '<!-- capsule c-3 -->', '*[A picture: A photo]*',
      '[^2]: Hannah Arendt, *The Human Condition*, University of Chicago Press, 1958, p. 7.',
    ].join('\n\n') + '\n');
  });
});
