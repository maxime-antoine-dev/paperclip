// The paged preview (lot 28): the page's CSS for Paged.js, and what each page's margins show.

import { describe, expect, it } from 'vitest';
import { layoutOf } from '@paperclip/core/layout';
import { pageCss, pageMarks, pageNumberAt } from '../src/write/paged.ts';

const sheet = (layout: object) => layoutOf({ preset: 'article', layout });

describe('the paged preview (lot 28)', () => {
  it('sets the paper and margins, and notes at the foot of the page', () => {
    const css = pageCss(sheet({ page: { size: 'letter', margins: { top: 30, left: 20 } } }));
    expect(css).toContain('size: 215.9mm 279.4mm; margin: 30mm 25mm 25mm 20mm;');
    expect(css).toContain('.paged-note { float: footnote; }');
    expect(css).toContain('counter(footnote-marker)');
  });

  it('numbers pages from the chosen page, at the chosen number, in the chosen figures', () => {
    const layout = sheet({ page: { titlePage: true, numbers: { from: 3, start: 1, style: 'roman' } } });
    expect([1, 2, 3, 4, 5].map((i) => pageNumberAt(layout, i))).toEqual(['', '', 'i', 'ii', 'iii']);
    expect(pageNumberAt(sheet({ page: { numbers: { show: false } } }), 4)).toBe('');
  });

  it('puts the header, footer and number in the margins, none on the title page', () => {
    const layout = sheet({ page: { titlePage: true, header: '{title}', footer: 'Draft', numbers: { place: 'bottom-center', from: 2, start: 7 } } });
    expect([...pageMarks(layout, 'Ice', 1)]).toEqual([]);
    expect(Object.fromEntries(pageMarks(layout, 'Ice', 2))).toEqual({
      'top-center': { kind: 'header', text: 'Ice' },
      'bottom-center': { kind: 'footer', text: 'Draft  ·  7' },
    });
    const top = sheet({ page: { numbers: { place: 'top-right' } } });
    expect(Object.fromEntries(pageMarks(top, 'Ice', 1))).toEqual({ 'top-right': { kind: 'header', text: '1' } });
  });
});
