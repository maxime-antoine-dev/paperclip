// Lot 36: the piece's structure. Sections moved and undone, a section's own title and hidden
// heading, front matter, cross-references to figures and sections, a caption per figure,
// "Ibid." and short notes, the flow check, and every output reading them the same way.

import { describe, expect, it } from 'vitest';
import { importBoard } from '../src/importer.ts';
import { figureDisplay, figureCss, layoutOf } from '../src/layout.ts';
import { parseInline, inlineMarkdown, escapeMarkdown } from '../src/markdown.ts';
import { emptyBoard, INBOX, type Actor, type Board } from '../src/model.ts';
import { applyOp, type Op } from '../src/ops.ts';
import { pieceMarkdown } from '../src/piece-markdown.ts';
import { snapshotOf } from '../src/publishing.ts';
import { runShot, undoRun } from '../src/runs.ts';
import { inverseOf } from '../src/undo.ts';
import { assemblePiece, figureNumbers, numberedCaption, opensWithLink, shortNoteText, type CiteSource } from '../src/writing.ts';

const me: Actor = { kind: 'user', id: 'u1', name: 'Me' };
const at = (i: number) => ({ at: new Date(Date.UTC(2026, 11, 5, 9, i)).toISOString(), by: me });
const run = (b: Board, ...ops: Op[]) => ops.reduce((acc, op, i) => applyOp(acc, op, at(i)), b);
const yalom: CiteSource = { id: 'src_y', kind: 'book', title: 'Existential Psychotherapy: A Study of the Givens of Existence', authors: ['Irvin D. Yalom'], year: 1980, publishedIn: '', publisher: 'Basic Books', doi: '', url: 'https://example.org/yalom', pages: '', accessed: '' };
const arendt: CiteSource = { id: 'src_a', kind: 'book', title: 'The Human Condition', authors: ['Hannah Arendt'], year: 1958, publishedIn: '', publisher: 'University of Chicago Press', doi: '', url: '', pages: '', accessed: '' };
const sources = new Map([[yalom.id, yalom], [arendt.id, arendt]]);
const text = (piece: ReturnType<typeof assemblePiece>, id: string) => {
  const b = piece.sections.flatMap((s) => s.blocks).find((x) => x.capsule.id === id)!;
  return b.blocks.map((x) => (x.t === 'list' ? '' : x.c.map((n) => (n.t === 'text' ? n.v : n.t === 'ref' ? `[${n.n}]` : '')).join(''))).join('\n');
};

function board(): Board {
  return run(emptyBoard([{ id: 't-intro', title: 'Intro' }, { id: 't-data', title: 'Numbers: participation' }, { id: 't-end', title: 'End' }]),
    { op: 'addCapsule', capsule: { id: 'c-1', title: 'Opening', topic: 't-intro', text: 'As {fig:c-chart} shows, see {sec:t-end}.' } },
    { op: 'addCapsule', capsule: { id: 'c-pic', title: 'A photo', topic: 't-intro', image: 'https://example.org/p.png', caption: 'The hall, full', sourceId: 'src_y' } },
    { op: 'addCapsule', capsule: { id: 'c-chart', title: 'Turnout', topic: 't-data', image: 'https://example.org/c.png', text: 'Turnout fell.' } },
    { op: 'addCapsule', capsule: { id: 'c-2', title: 'Yalom', topic: 't-data', text: 'Death anxiety.', sourceId: 'src_y', locator: 'p. 12' } },
    { op: 'addCapsule', capsule: { id: 'c-3', title: 'Yalom again', topic: 't-data', text: 'However, freedom.', sourceId: 'src_y', locator: 'p. 14' } },
    { op: 'addCapsule', capsule: { id: 'c-4', title: 'Arendt', topic: 't-end', text: 'Action begins.', sourceId: 'src_a' } },
    { op: 'addCapsule', capsule: { id: 'c-5', title: 'Yalom later', topic: 't-end', text: 'Freedom, again.^[A note of mine.]', sourceId: 'src_y', locator: 'p. 20', connector: 'Back to Yalom' } },
  );
}

describe('cross-references (lot 36)', () => {
  it('reads {fig:id} and {sec:id}, keeps an escaped one as text, and writes them back', () => {
    expect(parseInline('See {fig:c-015}, {sec:t-a} and \\{fig:c-1}.')).toEqual([
      { t: 'text', v: 'See ' }, { t: 'xref', kind: 'fig', id: 'c-015' }, { t: 'text', v: ', ' }, { t: 'xref', kind: 'sec', id: 't-a' }, { t: 'text', v: ' and {fig:c-1}.' },
    ]);
    expect(parseInline('{tab:x} {fig:}')).toEqual([{ t: 'text', v: '{tab:x} {fig:}' }]);
    expect(inlineMarkdown(parseInline('a \\{fig:c-1} {sec:t-a}'))).toBe('a \\{fig:c-1} {sec:t-a}');
    expect(escapeMarkdown('{fig:c-1}')).toBe('\\{fig:c-1}');
  });

  it('numbers them from the piece’s real order, and follows a moved section', () => {
    let b = board();
    let piece = assemblePiece(b, sources);
    // Sections unnumbered (the blank preset): a section reads as its title.
    expect(text(piece, 'c-1')).toBe('As Figure 2 shows, see “End”.');
    expect(figureNumbers(piece).get('c-chart')).toBe(2);
    b = run(b, { op: 'updateWriting', patch: { preset: 'thesis', citations: 'notes' } });
    expect(text(assemblePiece(b, sources), 'c-1')).toBe('As Figure 2 shows, see Section 3.');
    // The data section moved first: its figure is now the first, the end section the second.
    b = run(b, { op: 'moveTopic', id: 't-data', before: 't-intro' }, { op: 'moveTopic', id: 't-end', before: 't-intro' });
    piece = assemblePiece(b, sources);
    expect(text(piece, 'c-1')).toBe('As Figure 1 shows, see Section 2.');
  });

  it('numbers only the sections printed with a heading', () => {
    const b = run(board(), { op: 'updateWriting', patch: { preset: 'thesis', citations: 'notes' } },
      { op: 'addTopic', topic: { id: 't-empty', title: 'Nothing yet' } }, { op: 'moveTopic', id: 't-empty', before: 't-intro' },
      { op: 'addCapsule', capsule: { id: 'c-idea', title: 'An idea', topic: 't-empty' } },
      { op: 'updateCapsule', id: 'c-1', patch: { text: 'See {sec:t-end} and {sec:t-empty}.' } });
    const piece = assemblePiece(b, sources, { all: true });
    expect(piece.sections.map((s) => s.number)).toEqual(['', '1', '2', '3']);
    expect(text(piece, 'c-1')).toBe('See Section 3 and Section ??.');
    expect(piece.checks.find((c) => c.kind === 'xref')).toMatchObject({ code: 'sec-empty', title: 'Nothing yet' });
  });

  it('says “??” and lists it in the checks when one points nowhere, or to a hidden heading', () => {
    const b = run(board(),
      { op: 'updateCapsule', id: 'c-1', patch: { text: 'See {fig:c-zz}, {fig:c-2}, {sec:t-zz} and {sec:t-end}.' } },
      { op: 'updateTopic', id: 't-end', patch: { hideHeading: true } });
    const piece = assemblePiece(b, sources);
    expect(text(piece, 'c-1')).toBe('See Figure ??, Figure ??, Section ?? and Section ??.');
    expect(piece.checks.filter((c) => c.kind === 'xref').map((c) => c.code)).toEqual(['fig-nothing', 'fig-no-figure', 'sec-nothing', 'sec-hidden']);
    // Figures referred to while their captions are not numbered: said once, first.
    expect(piece.checks[0]).toMatchObject({ code: 'numbering', capsuleId: '' });
    const numbered = run(b, { op: 'updateWriting', patch: { layout: { figures: { numbered: true } } } });
    expect(assemblePiece(numbered, sources).checks.some((c) => c.code === 'numbering')).toBe(false);
  });

  it('resolves them inside notes and in French', () => {
    const b = run(board(), { op: 'updateCapsule', id: 'c-1', patch: { text: 'Here.^[Compare {fig:c-chart}.]' } }, { op: 'updateWriting', patch: { language: 'fr' } });
    expect(assemblePiece(b, sources).notes[0]).toBe('Compare Figure 2.');
  });
});

describe('sections in the piece (lot 36)', () => {
  it('titles a section by its heading, and a hidden one has no number and is skipped by section references', () => {
    let b = run(board(), { op: 'updateWriting', patch: { preset: 'thesis', citations: 'notes' } },
      { op: 'updateTopic', id: 't-data', patch: { heading: 'Who takes part' } },
      { op: 'updateTopic', id: 't-intro', patch: { hideHeading: true, newPage: true } });
    const piece = assemblePiece(b, sources);
    expect(piece.sections.map((s) => [s.number, s.title, s.hidden, s.newPage])).toEqual([
      ['', 'Intro', true, true], ['1', 'Who takes part', false, false], ['2', 'End', false, false],
    ]);
    expect(text(piece, 'c-1')).toBe('As Figure 2 shows, see Section 2.');
    const md = pieceMarkdown(piece, 'Piece', () => null);
    expect(md).not.toContain('## Intro');
    expect(md).toContain('## 1. Who takes part');
    const snap = snapshotOf(piece, 'Piece', () => null);
    expect(snap.sections.map((s) => s.heading)).toEqual(['', '1. Who takes part', '2. End']);
    // Undone, the heading goes back to the name.
    const before = b;
    b = run(b, { op: 'updateTopic', id: 't-data', patch: { heading: '' } });
    expect(inverseOf(before, { op: 'updateTopic', id: 't-data', patch: { heading: '' } }, b)).toEqual([{ op: 'updateTopic', id: 't-data', patch: { heading: 'Who takes part' } }]);
  });

  it('undoes a move in front of a topic by putting it back in front of the one that followed it', () => {
    const before = board();
    const op: Op = { op: 'moveTopic', id: 't-end', before: 't-intro' };
    const after = run(before, op);
    const undo = inverseOf(before, op, after);
    expect(undo).toEqual([{ op: 'moveTopic', id: 't-end', before: null }]);
    expect(run(after, ...undo).topics.map((t) => t.id)).toEqual(before.topics.map((t) => t.id));
  });

  it('brings a deleted section back with how it showed in the piece', () => {
    const before = run(board(), { op: 'updateTopic', id: 't-end', patch: { heading: 'Coda', newPage: true } },
      { op: 'deleteCapsule', id: 'c-4' }, { op: 'deleteCapsule', id: 'c-5' });
    const op: Op = { op: 'deleteTopic', id: 't-end' };
    const after = run(before, op);
    expect(run(after, ...inverseOf(before, op, after)).topics).toEqual(before.topics);
    const { ops: undo } = undoRun(after, runShot(before, after, [op]));
    expect(run(after, ...undo).topics).toEqual(before.topics);
  });

  it('puts sections back in their order when an app’s run moved one past another it changed', () => {
    const before = board();
    const ops: Op[] = [{ op: 'updateTopic', id: 't-intro', patch: { heading: 'Opening' } }, { op: 'moveTopic', id: 't-end', before: 't-intro' }];
    const after = run(before, ...ops);
    const { ops: undo, kept } = undoRun(after, runShot(before, after, ops));
    expect(kept).toBe(0);
    expect(run(after, ...undo).topics).toEqual(before.topics);
  });

  it('undoes an AI app’s change to a section’s heading and place', () => {
    const before = board();
    const ops: Op[] = [{ op: 'updateTopic', id: 't-end', patch: { heading: 'Coda', newPage: true } }, { op: 'moveTopic', id: 't-end', before: 't-intro' }];
    const after = run(before, ...ops);
    const { ops: undo } = undoRun(after, runShot(before, after, ops));
    const back = run(after, ...undo);
    expect(back.topics).toEqual(before.topics);
  });
});

describe('front matter (lot 36)', () => {
  it('goes under the title in Markdown and in a published page, the abstract’s notes first', () => {
    const b = run(board(), { op: 'updateWriting', patch: { subtitle: 'A study', authors: 'Ada Lovelace', abstract: 'We *asked*.^[In 2026.]' } });
    const piece = assemblePiece(b, sources);
    expect(piece.front.subtitle).toBe('A study');
    expect(piece.notes[0]).toBe('In 2026.');
    const md = pieceMarkdown(piece, 'Piece', () => null);
    expect(md.startsWith('# Piece\n\n*A study*\n\nAda Lovelace\n\n## Abstract\n\nWe *asked*.[^1]')).toBe(true);
    // Lot 37: a lot 36 line of text is one author.
    expect(snapshotOf(piece, 'Piece', () => null).front?.authors).toEqual([{ name: 'Ada Lovelace' }]);
    expect(snapshotOf(assemblePiece(board(), sources), 'Piece', () => null)).not.toHaveProperty('front');
  });
});

describe('notes and captions (lot 36)', () => {
  it('says “Ibid.” right after a note to the same source, and a short form later', () => {
    const piece = assemblePiece(board(), sources);
    // Notes: the photo's source is a caption, not a note; Yalom p. 12, Ibid. p. 14, Arendt, the author's own note, Yalom short.
    expect(piece.notes).toEqual([
      'Irvin D. Yalom, *Existential Psychotherapy: A Study of the Givens of Existence*, Basic Books, 1980, p. 12. https://example.org/yalom',
      'Ibid., p. 14.',
      'Hannah Arendt, *The Human Condition*, University of Chicago Press, 1958.',
      'A note of mine.',
      'Yalom, *Existential Psychotherapy*, p. 20.',
    ]);
    // A whole work right after one of its pages is not "Ibid.".
    const whole = assemblePiece(run(board(), { op: 'updateCapsule', id: 'c-3', patch: { locator: '' } }), sources);
    expect(whole.notes[1]).toBe('Yalom, *Existential Psychotherapy*.');
    expect(shortNoteText({ ...arendt, title: 'One Two Three Four Five Six' })).toBe('Arendt, *One Two Three Four…*.');
  });

  it('puts the capsule’s caption after the figure’s number, and leaves the link out of the source line', () => {
    let b = board();
    let piece = assemblePiece(b, sources);
    const pic = piece.sections[0].blocks.find((x) => x.capsule.id === 'c-pic')!;
    expect(pic.figure?.caption).toBe('Source: Irvin D. Yalom, *Existential Psychotherapy: A Study of the Givens of Existence*, Basic Books, 1980.');
    expect(numberedCaption(piece, pic, 1, pic.figure!.caption)).toBe(`The hall, full. ${pic.figure!.caption}`);
    b = run(b, { op: 'updateWriting', patch: { layout: { figures: { numbered: true } } } });
    piece = assemblePiece(b, sources);
    expect(numberedCaption(piece, pic, 1, '')).toBe('**Figure 1.** The hall, full.');
  });
});

describe('the flow check (lot 36)', () => {
  it('flags a written block after another that starts with no link and has no connector', () => {
    const flow = assemblePiece(board(), sources).checks.filter((c) => c.kind === 'flow').map((c) => c.capsuleId);
    // c-2 "Death anxiety." follows c-chart: no link. c-3 opens with "However". c-5 has a connector. Firsts of a section are not checked.
    expect(flow).toEqual(['c-2']);
    expect(opensWithLink('Cependant, la liberté')).toBe(true);
    expect(opensWithLink('« Or le temps passe »')).toBe(true);
    expect(opensWithLink('Orange skies')).toBe(false);
  });
});

describe('a figure’s display (lot 36)', () => {
  it('wraps the text around a figure on a side only, at most 70% wide', () => {
    const layout = layoutOf({});
    expect(figureDisplay(layout, { wrap: true, align: 'right', width: 90 })).toMatchObject({ wrap: true, width: 70 });
    expect(figureDisplay(layout, { wrap: true })).toMatchObject({ wrap: false, align: 'center' });
    expect(figureCss({ width: 40, align: 'left', wrap: true })).toMatchObject({ float: 'left', width: '40%' });
  });
});

describe('importing a board (lot 36)', () => {
  it('keeps a section’s heading settings and a capsule’s caption, connector and display', () => {
    const b = run(board(), { op: 'updateTopic', id: 't-end', patch: { heading: 'Coda', hideHeading: true, newPage: true } },
      { op: 'updateCapsule', id: 'c-pic', patch: { display: { wrap: true, align: 'left' } } });
    const { board: back } = importBoard(JSON.parse(JSON.stringify(b)), me, '2026-12-05T10:00:00.000Z');
    expect(back.topics.find((t) => t.id === 't-end')).toMatchObject({ heading: 'Coda', hideHeading: true, newPage: true });
    expect(back.topics.find((t) => t.id === INBOX)).not.toHaveProperty('heading');
    expect(back.capsules.find((c) => c.id === 'c-pic')).toMatchObject({ caption: 'The hall, full', display: { wrap: true, align: 'left' } });
    expect(back.capsules.find((c) => c.id === 'c-5')).toMatchObject({ connector: 'Back to Yalom' });
  });
});
