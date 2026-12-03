import { describe, expect, it } from 'vitest';
import { applyOp, type Op } from '../src/ops.ts';
import { emptyBoard, type Actor, type Board } from '../src/model.ts';
import { assemblePiece, cleanWriting, defaultWriting, figureNumbers, noteText, numberedCaption, PRESETS, presetTopics, referenceEntry, writingOf, type CiteSource } from '../src/writing.ts';
import { snapshotOf } from '../src/publishing.ts';

const me: Actor = { kind: 'user', id: 'u1', name: 'Me' };
const run = (b: Board, ...ops: Op[]) => ops.reduce((acc, op, i) => applyOp(acc, op, { at: new Date(Date.UTC(2026, 11, 2, 9, i)).toISOString(), by: me }), b);

const src = (over: Partial<CiteSource> & { id: string }): CiteSource => ({
  kind: 'book', title: '', authors: [], year: null, publishedIn: '', publisher: '', doi: '', url: '', pages: '', accessed: '', ...over,
});
const arendt = src({ id: 'src_a', title: 'The Human Condition', authors: ['Hannah Arendt'], year: 1958, publisher: 'University of Chicago Press' });
const piketty = src({ id: 'src_p', kind: 'article', title: 'Capital is back', authors: ['Thomas Piketty', 'Gabriel Zucman'], year: 2014, publishedIn: 'Quarterly Journal of Economics', pages: '1255-1310', doi: '10.1093/qje/qju018' });
const sources = new Map([arendt, piketty].map((s) => [s.id, s]));

/** Two sections; the second cites Arendt twice and Piketty once; one capsule is still unsorted. */
function board(preset: string): Board {
  const b = emptyBoard(
    [{ id: 't-one', title: 'One' }, { id: 't-two', title: 'Two' }],
    defaultWriting(preset),
  );
  return run(b,
    { op: 'addCapsule', capsule: { id: 'c-1', title: 'Opening', topic: 't-one', type: 'text', text: 'People act together.' } },
    { op: 'addCapsule', capsule: { id: 'c-2', title: 'Gap', topic: 't-one', type: 'idea' } },
    { op: 'addCapsule', capsule: { id: 'c-3', title: 'Action', topic: 't-two', type: 'quote', text: 'Action is the one activity.', sourceId: 'src_a', locator: 'p. 7' } },
    { op: 'addCapsule', capsule: { id: 'c-4', title: 'Wealth', topic: 't-two', type: 'study', text: 'Wealth grew **faster**.', sourceId: 'src_p' } },
    { op: 'addCapsule', capsule: { id: 'c-5', title: 'Labour', topic: 't-two', type: 'study', text: 'Labour is cyclical.', sourceId: 'src_a', locator: 'p. 98' } },
    { op: 'addCapsule', capsule: { id: 'c-6', title: 'Loose', text: 'Not placed yet.' } },
  );
}

describe('writing settings and presets (lot 4)', () => {
  it('fall back to the defaults on a board from before lot 4', () => {
    expect(writingOf(emptyBoard())).toEqual({ preset: 'blank', citations: 'notes', style: '', length: null, language: 'en' });
    expect(defaultWriting('thesis')).toMatchObject({ preset: 'thesis', citations: 'author-date' });
    expect(defaultWriting('nope').preset).toBe('blank');
    expect(cleanWriting({ length: '' })).toEqual({ length: null });
  });

  it('each give an export mode and topics with ids a board accepts', () => {
    for (const p of PRESETS) {
      expect(p.export.formats.length).toBeGreaterThan(0);
      expect(() => emptyBoard(p.topics, defaultWriting(p.id))).not.toThrow();
      for (const t of p.topics) expect(t.id).toMatch(/^[a-z0-9][a-z0-9-]{1,63}$/);
    }
  });
});

describe('a new project in French (lot 6)', () => {
  it('starts with every preset topic, and the inbox, in French; any other language keeps English', () => {
    for (const p of PRESETS) {
      const fr = presetTopics(p.id, 'fr');
      expect(fr.map((t) => t.id)).toEqual(p.topics.map((t) => t.id));
      // Every title and blurb has its French (none stays as it was, except words both languages share).
      const shared = new Set(['Introduction', 'Conclusion', 'Discussion', 'Impact', '']);
      fr.forEach((t, i) => {
        if (!shared.has(p.topics[i].title)) expect(t.title).not.toBe(p.topics[i].title);
        if (!shared.has(p.topics[i].blurb)) expect(t.blurb).not.toBe(p.topics[i].blurb);
      });
      expect(presetTopics(p.id, 'de')).toEqual(p.topics.map((t) => ({ ...t })));
    }
    expect(presetTopics('article', 'fr')[0]).toEqual({ id: 'hook', title: 'L’accroche', blurb: 'L’ouverture\u00a0: une scène, une citation, un chiffre.' });
    expect(emptyBoard([], defaultWriting('blank', 'fr')).topics[0].title).toBe('À trier');
    expect(emptyBoard([], defaultWriting('blank', 'es')).topics[0].title).toBe('Unsorted');
  });
});

describe('citations (lot 4)', () => {
  it('write a note and a reference for a book and for an article', () => {
    expect(noteText(arendt, 'p. 7')).toBe('Hannah Arendt, *The Human Condition*, University of Chicago Press, 1958, p. 7.');
    expect(noteText(piketty)).toBe('Thomas Piketty and Gabriel Zucman, “Capital is back”, *Quarterly Journal of Economics*, 2014. https://doi.org/10.1093/qje/qju018');
    expect(referenceEntry(piketty, 'author-date')).toBe('Thomas Piketty and Gabriel Zucman (2014). “Capital is back”. *Quarterly Journal of Economics*, pp. 1255-1310. https://doi.org/10.1093/qje/qju018');
    expect(referenceEntry(arendt, 'numbered')).toBe('Hannah Arendt. *The Human Condition*. University of Chicago Press, 1958.');
  });

  it('keep a title that has Markdown marks as it is', () => {
    const odd = src({ id: 'src_o', title: 'On *stars* and snake_case' });
    expect(noteText(odd)).toBe('*On \\*stars\\* and snake\\_case*.');
  });
});

describe('the piece (lot 4)', () => {
  it('follows the board: topics in order, Unsorted left out, gaps kept only for the editor', () => {
    const all = assemblePiece(board('article'), sources, { all: true });
    expect(all.sections.map((s) => [s.topic.title, s.blocks.map((b) => b.capsule.id)])).toEqual([['One', ['c-1', 'c-2']], ['Two', ['c-3', 'c-4', 'c-5']]]);
    expect(all.unsorted).toBe(1);
    expect(all.words).toBe(3 + 5 + 3 + 3);
    const exported = assemblePiece(board('article'), sources);
    expect(exported.sections[0].blocks.map((b) => b.capsule.id)).toEqual(['c-1']);
  });

  it('cites with notes, numbering them in order', () => {
    const p = assemblePiece(board('article'), sources);
    expect(p.sections[1].blocks.map((b) => b.cite)).toEqual([{ note: 1 }, { note: 2 }, { note: 3 }]);
    expect(p.notes[0]).toBe('Hannah Arendt, *The Human Condition*, University of Chicago Press, 1958, p. 7.');
    expect(p.references).toEqual([]);
  });

  it('cites with author and year, and sorts the references by author', () => {
    const p = assemblePiece(board('thesis'), sources);
    expect(p.sections.map((s) => s.number)).toEqual(['1', '2']);
    expect(p.sections[1].blocks.map((b) => b.cite)).toEqual([{ mark: '(Arendt 1958, p. 7)' }, { mark: '(Piketty and Zucman 2014)' }, { mark: '(Arendt 1958, p. 98)' }]);
    expect(p.references.map((r) => r.slice(0, 20))).toEqual(['Hannah Arendt (1958)', 'Thomas Piketty and G']);
    expect(p.notes).toEqual([]);
  });

  it('cites with numbers in the order sources first appear, and lists them so', () => {
    const p = assemblePiece(board('grant'), sources);
    expect(p.sections[1].blocks.map((b) => b.cite)).toEqual([{ mark: '[1, p. 7]' }, { mark: '[2]' }, { mark: '[1, p. 98]' }]);
    expect(p.references.map((r) => r.slice(0, 4))).toEqual(['[1] ', '[2] ']);
  });

  it('lists the references its marks point to, whatever the preset, and sorts them by family name', () => {
    const kahneman = src({ id: 'src_k', title: 'Thinking, Fast and Slow', authors: ['Daniel Kahneman'], year: 2011 });
    const b = run(board('article'),
      { op: 'updateWriting', patch: { citations: 'author-date' } },
      { op: 'addCapsule', capsule: { id: 'c-k', title: 'Fast', topic: 't-one', type: 'study', text: 'We think fast.', sourceId: 'src_k' } },
    );
    const p = assemblePiece(b, new Map([...sources, ['src_k', kahneman]]));
    // Arendt, Kahneman, Piketty: family names, not Daniel before Hannah.
    expect(p.references.map((r) => r.split(' (')[0])).toEqual(['Hannah Arendt', 'Daniel Kahneman', 'Thomas Piketty and Gabriel Zucman']);
    expect(assemblePiece(run(board('article'), { op: 'updateWriting', patch: { citations: 'numbered' } }), sources).references).toHaveLength(2);
    // Notes carry the whole citation: no list comes with them.
    expect(assemblePiece(board('article'), sources).references).toEqual([]);
  });

  it('numbers citations in the editor as the export does: an empty block cites nothing yet', () => {
    const b = run(board('grant'),
      { op: 'addCapsule', capsule: { id: 'c-0', title: 'Empty', topic: 't-two', type: 'study', sourceId: 'src_p', before: 'c-3' } },
    );
    const editor = assemblePiece(b, sources, { all: true });
    const exported = assemblePiece(b, sources);
    expect(editor.sections[1].blocks.map((x) => x.cite)).toEqual([null, { mark: '[1, p. 7]' }, { mark: '[2]' }, { mark: '[1, p. 98]' }]);
    expect(exported.sections[1].blocks.map((x) => x.cite)).toEqual([{ mark: '[1, p. 7]' }, { mark: '[2]' }, { mark: '[1, p. 98]' }]);
    expect(editor.references).toEqual(exported.references);
  });

  it('gives an investigation its annex, and a script its timings and quotes to read out', () => {
    const inv = assemblePiece(board('investigation'), sources);
    expect(inv.annex.map((a) => [a.entry.split('.')[0], a.sections])).toEqual([['Hannah Arendt', ['Two']], ['Thomas Piketty and Gabriel Zucman', ['Two']]]);
    const pod = assemblePiece(board('podcast'), sources);
    expect(pod.mode.script).toBe(true);
    expect(pod.sections[1].blocks.map((b) => b.readOut)).toEqual([true, false, false]);
    expect(pod.sections[1].minutes).toBe(0.1);
    expect(pod.annex.map((a) => a.n)).toEqual([1, 2]);
  });

  it('shows a chart or a picture with its source line, and cites a free-text source', () => {
    const b = run(emptyBoard([{ id: 't-a', title: 'A' }]),
      { op: 'addCapsule', capsule: { id: 'c-f', title: 'Fig', topic: 't-a', type: 'picture', image: 'file:abc', sourceId: 'src_a' } },
      { op: 'addCapsule', capsule: { id: 'c-n', title: 'Note', topic: 't-a', type: 'study', text: 'A claim.', source: 'Le Monde, 3 May 2024' } },
      { op: 'addCapsule', capsule: { id: 'c-x', title: 'Old', topic: 't-a', type: 'picture', image: 'photo.jpg' } },
    );
    const p = assemblePiece(b, sources);
    const [fig, note] = p.sections[0].blocks;
    expect(fig.figure).toEqual({ kind: 'image', caption: 'Source: Hannah Arendt, *The Human Condition*, University of Chicago Press, 1958.' });
    expect(fig.cite).toBeNull();
    expect(note.cite).toEqual({ note: 1 });
    expect(p.notes).toEqual(['Le Monde, 3 May 2024.']);
    // A bare file name from an imported board was never uploaded: nothing to show, so no block.
    expect(p.sections[0].blocks).toHaveLength(2);
  });
});

describe('numbered figures (lot 34)', () => {
  const withFigures = (numbered: boolean, language = 'en') => run(emptyBoard([{ id: 't-one', title: 'One' }], { ...defaultWriting('article', language), layout: { figures: { numbered } } }),
    { op: 'addCapsule', capsule: { id: 'c-1', title: 'Text first', topic: 't-one', text: 'Words.' } },
    { op: 'addCapsule', capsule: { id: 'c-2', title: 'A photo of a club', topic: 't-one', image: 'file:f_1', sourceId: 'src_a' } },
    { op: 'addCapsule', capsule: { id: 'c-3', title: 'Ratings?', topic: 't-one', image: 'https://example.org/r.png', display: { width: 50 } } },
  );

  it('numbers the figures in the order of the piece, and puts the number before the caption when the layout says so', () => {
    const piece = assemblePiece(withFigures(true), sources);
    const numbers = figureNumbers(piece);
    expect([...numbers]).toEqual([['c-2', 1], ['c-3', 2]]);
    const [, photo, ratings] = piece.sections[0].blocks;
    expect(numberedCaption(piece, photo, numbers.get('c-2'), 'Source: Arendt.')).toBe('**Figure 1.** A photo of a club. Source: Arendt.');
    expect(numberedCaption(piece, ratings, numbers.get('c-3'), '')).toBe('**Figure 2.** Ratings?');
    const plain = assemblePiece(withFigures(false), sources);
    expect(numberedCaption(plain, plain.sections[0].blocks[1], 1, 'Source: Arendt.')).toBe('Source: Arendt.');
  });

  it('publishes the numbered captions and a figure\'s own display', () => {
    const piece = assemblePiece(withFigures(true, 'fr'), sources);
    const snap = snapshotOf(piece, 'Title', (b) => ({ kind: 'link', href: 'https://example.org/x.png', alt: b.capsule.title, caption: b.figure?.caption ?? '' }));
    const blocks = snap.sections[0].blocks;
    expect(blocks.map((b) => b.figure && 'caption' in b.figure ? b.figure.caption : null)).toEqual([
      null, expect.stringMatching(/^\*\*Figure 1\.\*\* A photo of a club\. Source/), '**Figure 2.** Ratings?',
    ]);
    expect(blocks.map((b) => b.display ?? null)).toEqual([null, null, { width: 50 }]);
    // A figure that cannot be drawn keeps its number: no output skips one.
    const gone = snapshotOf(piece, 'Title', (b) => (b.capsule.id === 'c-2' ? { kind: 'missing', alt: b.capsule.title, reason: 'The file is gone.' } : null));
    expect(gone.sections[0].blocks[1].figure).toEqual({ kind: 'missing', alt: 'Figure 1: A photo of a club', reason: 'The file is gone.' });
  });
});
