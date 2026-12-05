// Lot 37: the authors as a list with their affiliations, the byline every output writes, and
// the front matter's own text types.

import { describe, expect, it } from 'vitest';
import { cleanDisplay, figureCss, figureDisplay, layoutOf, TEXT_KINDS } from '../src/layout.ts';
import { emptyBoard, type Actor, type Board } from '../src/model.ts';
import { applyOp, type Op } from '../src/ops.ts';
import { pieceMarkdown } from '../src/piece-markdown.ts';
import { snapshotOf } from '../src/publishing.ts';
import { runShot, undoRun } from '../src/runs.ts';
import { inverseOf } from '../src/undo.ts';
import { assemblePiece, authorsOf, bylineLines, bylineOf, cleanWriting, WritingError, writingOf } from '../src/writing.ts';

const me: Actor = { kind: 'user', id: 'u1', name: 'Me' };
const at = (i: number) => ({ at: new Date(Date.UTC(2026, 11, 5, 9, i)).toISOString(), by: me });
const run = (b: Board, ...ops: Op[]) => ops.reduce((acc, op, i) => applyOp(acc, op, at(i)), b);
const board = () => run(emptyBoard([{ id: 't-1', title: 'Intro' }]),
  { op: 'addCapsule', capsule: { id: 'c-1', title: 'Opening', topic: 't-1', text: 'Hello.' } });

const three = [
  { name: 'Ada Lovelace', affiliation: 'University of London' },
  { name: 'Charles Babbage', affiliation: 'Cambridge' },
  { name: 'Mary Somerville', affiliation: 'University of London' },
];

describe('authors (lot 37)', () => {
  it('takes a list of authors with affiliations, of names, or text one per line or after ";"', () => {
    expect(cleanWriting({ authors: three }).authors).toEqual(three);
    expect(cleanWriting({ authors: ['Ada Lovelace', '  Charles  Babbage '] }).authors).toEqual([{ name: 'Ada Lovelace' }, { name: 'Charles Babbage' }]);
    expect(cleanWriting({ authors: 'Ada Lovelace; Charles Babbage\nMary Somerville' }).authors).toHaveLength(3);
    expect(cleanWriting({ authors: [{ name: '', affiliation: '' }, { name: 'Ada' }] }).authors).toEqual([{ name: 'Ada' }]);
    expect(cleanWriting({ authors: '' }).authors).toEqual([]);
    expect(() => cleanWriting({ authors: [{ name: '', affiliation: 'Cambridge' }] })).toThrow(WritingError);
    expect(() => cleanWriting({ authors: [{ name: 'Ada', email: 'a@b.c' }] })).toThrow(/not "email"/);
    expect(() => cleanWriting({ authors: 42 })).toThrow(WritingError);
  });

  it('numbers affiliations only when there are several, each written once', () => {
    expect(bylineOf(three)).toEqual({
      names: [{ name: 'Ada Lovelace', mark: '1' }, { name: 'Charles Babbage', mark: '2' }, { name: 'Mary Somerville', mark: '1' }],
      affiliations: [{ mark: '1', text: 'University of London' }, { mark: '2', text: 'Cambridge' }],
    });
    const same = three.map((a) => ({ ...a, affiliation: 'Cambridge' }));
    expect(bylineOf(same).names.every((n) => n.mark === '')).toBe(true);
    expect(bylineOf(same).affiliations).toEqual([{ mark: '', text: 'Cambridge' }]);
    expect(bylineLines(three, 'and')).toEqual(['Ada Lovelace¹, Charles Babbage² and Mary Somerville¹', '¹ University of London', '² Cambridge']);
    expect(bylineLines([{ name: 'Ada' }, { name: 'Charles' }], 'et')).toEqual(['Ada et Charles']);
  });

  it('reads a lot 36 board’s line of text as one author', () => {
    const old = { ...board(), writing: { ...writingOf(board()), authors: 'Ada Lovelace and Charles Babbage' } };
    expect(authorsOf(writingOf(old))).toEqual([{ name: 'Ada Lovelace and Charles Babbage' }]);
    expect(assemblePiece(old, new Map()).front.authors).toEqual([{ name: 'Ada Lovelace and Charles Babbage' }]);
  });

  it('is stored only when set, and undone, by hand and in an app’s run', () => {
    const before = run(board(), { op: 'updateWriting', patch: { authors: [{ name: 'Ada Lovelace' }] } });
    const op: Op = { op: 'updateWriting', patch: { authors: three } };
    const after = run(before, op);
    expect(after.writing?.authors).toEqual(three);
    expect(run(after, ...inverseOf(before, op, after)).writing).toEqual(before.writing);
    const { ops } = undoRun(after, runShot(before, after, [op]));
    expect(run(after, ...ops).writing).toEqual(before.writing);
    expect(run(after, { op: 'updateWriting', patch: { authors: [] } }).writing).not.toHaveProperty('authors');
    // From none at all, undoing takes them away again.
    const fresh = board();
    const set = run(fresh, op);
    expect(run(set, ...inverseOf(fresh, op, set)).writing).not.toHaveProperty('authors');
  });

  it('writes the byline in Markdown and keeps it in a published page', () => {
    const piece = assemblePiece(run(board(), { op: 'updateWriting', patch: { subtitle: 'A study', authors: three } }), new Map());
    expect(pieceMarkdown(piece, 'Piece', () => null).startsWith('# Piece\n\n*A study*\n\nAda Lovelace¹, Charles Babbage² and Mary Somerville¹\n\n*¹ University of London*\n\n*² Cambridge*')).toBe(true);
    expect(snapshotOf(piece, 'Piece', () => null).front?.authors).toEqual(three);
  });
});

describe('the front matter’s text types (lot 37)', () => {
  it('are in every sheet, a board’s from before them included, and can be changed', () => {
    for (const k of ['subtitle', 'authors', 'affiliation', 'abstract']) expect(TEXT_KINDS.some((x) => x.id === k)).toBe(true);
    expect(layoutOf({ preset: 'thesis', layout: { styles: { body: { size: 12 } } } }).styles.subtitle.italic).toBe(true);
    const b = run(board(), { op: 'updateWriting', patch: { layout: { styles: { authors: { bold: true, caps: 'small' } } } } });
    expect(layoutOf(writingOf(b)).styles.authors).toMatchObject({ bold: true, caps: 'small' });
  });
});

describe('room around one figure (lot 37)', () => {
  it('is kept in points, added above and below a figure, and beside one the text wraps', () => {
    expect(cleanDisplay({ space: 18.04 })).toEqual({ space: 18 });
    expect(cleanDisplay({ space: 0 })).toBeNull();
    expect(() => cleanDisplay({ space: 100 })).toThrow();
    const layout = layoutOf({ preset: 'blank' });
    expect(figureDisplay(layout, undefined).space).toBe(0);
    expect(figureCss(figureDisplay(layout, { space: 18 }))).toMatchObject({ 'padding-top': '18pt', 'padding-bottom': '18pt' });
    expect(figureCss(figureDisplay(layout, undefined))).not.toHaveProperty('padding-top');
    expect(figureCss(figureDisplay(layout, { align: 'right', wrap: true, width: 40, space: 12 }))).toMatchObject({ 'margin-left': 'calc(2em + 12pt)', 'margin-bottom': 'calc(1.2em + 12pt)' });
  });
});
