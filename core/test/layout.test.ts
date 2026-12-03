import { describe, expect, it } from 'vitest';
import { describeOps } from '../src/ai.ts';
import { cleanLayoutPatch, LayoutError, layoutFonts, layoutOf, pageNumberText, presetLayout, storedLayout, styleCss, TEXT_KINDS } from '../src/layout.ts';
import { emptyBoard } from '../src/model.ts';
import { applyOp } from '../src/ops.ts';
import { defaultWriting, writingOf } from '../src/writing.ts';

const at = '2026-12-03T00:00:00.000Z';
const by = { kind: 'user' as const, id: 'u1', name: 'Ann' };

describe('a document’s layout (lot 26)', () => {
  it('gives every text type a full style, and each preset its own page', () => {
    const base = presetLayout('article');
    for (const k of TEXT_KINDS) expect(Object.keys(base.styles[k.id]).sort()).toEqual(['align', 'bold', 'caps', 'color', 'font', 'indent', 'italic', 'lineHeight', 'size', 'spaceAfter', 'spaceBefore', 'underline']);
    expect(base.page).toMatchObject({ size: 'a4', titlePage: false, contents: { show: false }, numbers: { show: true, from: 1, start: 1 } });
    const thesis = presetLayout('thesis');
    expect(thesis.page).toMatchObject({ titlePage: true, contents: { show: true, depth: 2 }, numbers: { from: 2, start: 2, place: 'bottom-center' } });
    expect(thesis.styles.body.align).toBe('justify');
    expect(presetLayout('unknown')).toEqual(presetLayout('blank'));
  });

  it('checks a change: known keys only, numbers in range and rounded, colours normalized', () => {
    expect(cleanLayoutPatch({ styles: { h1: { size: '20.3', color: '#ABC', font: 'lora', lineHeight: 1.234 } }, page: { margins: { top: 30 }, numbers: { from: 3 } } }))
      .toEqual({ styles: { h1: { size: 20.5, color: '#aabbcc', font: 'lora', lineHeight: 1.25 } }, page: { margins: { top: 30 }, numbers: { from: 3 } } });
    expect(cleanLayoutPatch({ styles: { h1: null, body: { color: '' } } })).toEqual({ styles: { h1: null, body: { color: '' } } });
    // Rounded in decimal: 1.15 stays 1.15, not 1.1500000000000001.
    expect(cleanLayoutPatch({ styles: { h1: { lineHeight: 1.15, size: 10.3 } } })).toEqual({ styles: { h1: { lineHeight: 1.15, size: 10.5 } } });
    const refused = (raw: unknown) => { try { cleanLayoutPatch(raw); return ''; } catch (e) { return e instanceof LayoutError ? e.message : 'other'; } };
    expect(refused({ styles: { h4: {} } })).toMatch(/no text type "h4"/);
    expect(refused({ styles: { body: { weight: 700 } } })).toMatch(/no "weight"/);
    expect(refused({ styles: { body: { font: 'Comic Sans' } } })).toMatch(/one of the fonts/);
    expect(refused({ styles: { body: { size: 200 } } })).toMatch(/from 6 to 96/);
    expect(refused({ styles: { body: { color: 'red' } } })).toMatch(/#1a2b3c/);
    expect(refused({ page: { numbers: { place: 'middle' } } })).toMatch(/bottom-center/);
    expect(refused({ page: { header: 'x'.repeat(201) } })).toMatch(/at most 200/);
    expect(refused({ page: { orientation: 'landscape' } })).toMatch(/no "orientation"/);
    expect(refused([])).toMatch(/object with styles and page/);
  });

  it('stores only what differs, and null puts a setting back to the preset’s', () => {
    let stored = storedLayout(undefined, { styles: { h1: { color: '#123456', size: 18 } }, page: { numbers: { place: 'top-right' } } });
    expect(stored).toEqual({ styles: { h1: { color: '#123456', size: 18 } }, page: { numbers: { place: 'top-right' } } });
    stored = storedLayout(stored, { styles: { h1: { size: null } } });
    expect(stored).toEqual({ styles: { h1: { color: '#123456' } }, page: { numbers: { place: 'top-right' } } });
    stored = storedLayout(stored, { styles: { h1: null }, page: null });
    expect(stored).toBeUndefined();
    // Resetting what was never set leaves nothing behind, so the board does not change.
    expect(storedLayout(undefined, { styles: { body: null } })).toBeUndefined();
    expect(storedLayout({ page: { header: 'x' } }, { styles: { body: { size: null } } })).toEqual({ page: { header: 'x' } });
    const b = emptyBoard([], defaultWriting('article'));
    expect(applyOp(b, { op: 'updateWriting', patch: { layout: { styles: { body: null } } } }, { at, by }).writing).not.toHaveProperty('layout');
  });

  it('is changed by updateWriting, merged, in the history, the same on every replay', () => {
    let b = emptyBoard([], defaultWriting('thesis'));
    b = applyOp(b, { op: 'updateWriting', patch: { layout: { styles: { h1: { font: 'lora', size: 18 } } } } }, { at, by });
    b = applyOp(b, { op: 'updateWriting', patch: { layout: { styles: { h1: { color: '#336699' } }, page: { contents: { depth: 3 } } } } }, { at, by });
    expect(writingOf(b).layout).toEqual({ styles: { h1: { font: 'lora', size: 18, color: '#336699' } }, page: { contents: { depth: 3 } } });
    const layout = layoutOf(writingOf(b));
    expect(layout.styles.h1).toMatchObject({ font: 'lora', size: 18, color: '#336699', bold: true });
    expect(layout.page.contents).toEqual({ show: true, depth: 3, title: '' });
    expect(layout.styles.body.align).toBe('justify');
    // A change of preset keeps what was set by hand.
    b = applyOp(b, { op: 'updateWriting', patch: { preset: 'article' } }, { at, by });
    expect(layoutOf(writingOf(b)).styles.h1.font).toBe('lora');
    expect(layoutOf(writingOf(b)).styles.body.align).toBe('left');
    expect(() => applyOp(b, { op: 'updateWriting', patch: { layout: { styles: { h1: { size: 999 } } } } }, { at, by })).toThrow(/from 6 to 96/);
    expect(describeOps(b, [{ op: 'updateWriting', patch: { layout: { styles: { h1: {}, body: {} }, page: { numbers: {} } } } }]))
      .toEqual(['Change the writing settings: layout (heading 1), layout (body), layout (page numbers)']);
  });

  it('writes a style as CSS, the colour only when one is set', () => {
    const layout = presetLayout('article');
    expect(styleCss({ ...layout.styles.h1, color: '#336699', caps: 'small', underline: true }, 'h1')).toMatchObject({
      'font-family': '"Instrument Sans", system-ui, sans-serif', 'font-size': '15pt', 'font-weight': '700', 'text-decoration': 'underline',
      'font-variant-caps': 'small-caps', color: '#336699',
    });
    expect(styleCss(layout.styles.body, 'body')).not.toHaveProperty('color');
    expect(styleCss(layout.styles.references, 'references')).toMatchObject({ 'padding-left': '18pt', 'text-indent': '-18pt' });
    expect(layoutFonts(layout)).toEqual(['newsreader', 'instrument-sans']);
  });

  it('numbers pages in arabic or roman figures', () => {
    expect([1, 4, 9, 14, 40, 1999].map((n) => pageNumberText(n, 'roman'))).toEqual(['i', 'iv', 'ix', 'xiv', 'xl', 'mcmxcix']);
    expect(pageNumberText(7, 'arabic')).toBe('7');
  });
});
