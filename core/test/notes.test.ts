// Lot 27: notes of the author's own (^[…]) and two levels of headings in a capsule's text,
// numbered with the citations in the order of the piece, for every output.

import { describe, expect, it } from 'vitest';
import { boardOutline } from '../src/ai.ts';
import { blocksMarkdown, countWords, escapeMarkdown, notesIn, parseInline, parseMarkdown, plainText } from '../src/markdown.ts';
import { emptyBoard, type Actor, type Board } from '../src/model.ts';
import { applyOp, type Op } from '../src/ops.ts';
import { assemblePiece, defaultWriting, type CiteSource } from '../src/writing.ts';

const me: Actor = { kind: 'user', id: 'u1', name: 'Me' };
const run = (b: Board, ...ops: Op[]) => ops.reduce((acc, op, i) => applyOp(acc, op, { at: new Date(Date.UTC(2026, 11, 3, 9, i)).toISOString(), by: me }), b);
const arendt: CiteSource = { id: 'src_a', kind: 'book', title: 'The Human Condition', authors: ['Hannah Arendt'], year: 1958, publishedIn: '', publisher: 'University of Chicago Press', doi: '', url: '', pages: '', accessed: '' };

describe('notes in the text (lot 27)', () => {
  it('reads ^[…] as a note, with emphasis and links inside, and never a note in a note', () => {
    expect(parseInline('Elo^[See *Elo 1978*, [the book](https://example.org/elo).] works.')).toEqual([
      { t: 'text', v: 'Elo' },
      { t: 'note', c: [{ t: 'text', v: 'See ' }, { t: 'em', c: [{ t: 'text', v: 'Elo 1978' }] }, { t: 'text', v: ', ' }, { t: 'link', href: 'https://example.org/elo', c: [{ t: 'text', v: 'the book' }] }, { t: 'text', v: '.' }] },
      { t: 'text', v: ' works.' },
    ]);
    expect(parseInline('a^[outer ^[inner]] b')).toEqual([{ t: 'text', v: 'a' }, { t: 'note', c: [{ t: 'text', v: 'outer ^[inner]' }] }, { t: 'text', v: ' b' }]);
    // Empty, unclosed or escaped: plain text.
    expect(parseInline('x^[] y')).toEqual([{ t: 'text', v: 'x^[] y' }]);
    expect(parseInline('x^[ never closed')).toEqual([{ t: 'text', v: 'x^[ never closed' }]);
    expect(parseInline('x\\^[not a note]')).toEqual([{ t: 'text', v: 'x^[not a note]' }]);
    expect(escapeMarkdown('a^[b]')).toBe('a\\^\\[b\\]');
  });

  it('keeps a note’s words out of the text’s, and finds the notes in reading order', () => {
    const blocks = parseMarkdown('One two^[three four five].\n\n- six^[seven]\n- eight');
    expect(countWords(plainText(blocks))).toBe(4);
    expect(notesIn(blocks).map((n) => n.map((x) => (x.t === 'text' ? x.v : '')).join(''))).toEqual(['three four five', 'seven']);
  });

  it('reads ## as a heading 2 and ### as a heading 3', () => {
    expect(parseMarkdown('# A\n\n## B\n\n### C\n\n#### D').map((b) => (b.t === 'h' ? b.level : 0))).toEqual([2, 2, 3, 3]);
  });

  it('numbers the author’s notes and the citations together, in the order of the piece', () => {
    let b = emptyBoard([{ id: 't-one', title: 'One' }, { id: 't-two', title: 'Two' }], defaultWriting('article'));
    b = run(b,
      { op: 'addCapsule', capsule: { id: 'c-1', title: 'A', topic: 't-one', type: 'text', text: 'First^[A first note.] and second^[A *second* one.].', sourceId: 'src_a', locator: 'p. 7' } },
      { op: 'addCapsule', capsule: { id: 'c-2', title: 'B', topic: 't-two', type: 'text', text: '## Later\n\nThen^[A third note.].' } },
    );
    const piece = assemblePiece(b, new Map([['src_a', arendt]]));
    expect(piece.notes).toEqual(['A first note.', 'A *second* one.', expect.stringContaining('Arendt'), 'A third note.']);
    const [a] = piece.sections[0].blocks;
    expect(a.cite).toEqual({ note: 3 });
    expect(a.blocks[0]).toMatchObject({ t: 'p', c: [{ t: 'text', v: 'First' }, { t: 'ref', n: 1 }, { t: 'text', v: ' and second' }, { t: 'ref', n: 2 }, { t: 'text', v: '.' }] });
    const [later] = piece.sections[1].blocks;
    expect(later.blocks[0]).toEqual({ t: 'h', level: 2, c: [{ t: 'text', v: 'Later' }] });
    expect(later.blocks[1]).toMatchObject({ c: [{ t: 'text', v: 'Then' }, { t: 'ref', n: 4 }, { t: 'text', v: '.' }] });
    // Written back for the Markdown export: numbers as [^n], headings under the export's sections.
    expect(blocksMarkdown(later.blocks, 1)).toBe('### Later\n\nThen[^4].');
    // Author-date citations: the author's notes are still notes.
    const ad = run(b, { op: 'updateWriting', patch: { citations: 'author-date' } });
    expect(assemblePiece(ad, new Map([['src_a', arendt]])).notes).toEqual(['A first note.', 'A *second* one.', 'A third note.']);
  });

  it('counts a capsule’s notes in the board an AI reads', () => {
    let b = emptyBoard([{ id: 't-one', title: 'One' }]);
    b = run(b, { op: 'addCapsule', capsule: { id: 'c-1', title: 'A', topic: 't-one', type: 'text', text: 'One^[a] two^[b].' } });
    expect(boardOutline(b, new Map()).text).toContain('- c-1 [Text to write · Written · 2 notes] A');
  });
});
