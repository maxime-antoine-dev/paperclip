import { describe, expect, it } from 'vitest';
import { countWords, escapeMarkdown, parseInline, parseMarkdown, plainText } from '../src/markdown.ts';

describe('the written text, a small Markdown (lot 4)', () => {
  it('reads paragraphs, line breaks, emphasis, strong and links', () => {
    expect(parseMarkdown('Rents *rose* by **a third**.\nIn [Lyon](https://example.org/lyon) too.\n\nSecond.')).toEqual([
      { t: 'p', c: [
        { t: 'text', v: 'Rents ' }, { t: 'em', c: [{ t: 'text', v: 'rose' }] }, { t: 'text', v: ' by ' },
        { t: 'strong', c: [{ t: 'text', v: 'a third' }] }, { t: 'text', v: '.' }, { t: 'br' }, { t: 'text', v: 'In ' },
        { t: 'link', href: 'https://example.org/lyon', c: [{ t: 'text', v: 'Lyon' }] }, { t: 'text', v: ' too.' },
      ] },
      { t: 'p', c: [{ t: 'text', v: 'Second.' }] },
    ]);
  });

  it('reads quotes, lists and small headings', () => {
    const blocks = parseMarkdown('### Why\n> To be or\n> not to be\n\n- one\n- two\n  continued\n1. first\n2) second');
    expect(blocks.map((b) => b.t)).toEqual(['h', 'quote', 'list', 'list']);
    expect(plainText(blocks)).toBe('Why\n\nTo be or\nnot to be\n\n- one\n- two\ncontinued\n\n- first\n- second');
    expect(blocks[3]).toMatchObject({ t: 'list', ordered: true });
  });

  it('never makes a link of anything but http, https or mailto, and keeps HTML as text', () => {
    expect(parseInline('[click](javascript:alert(1)) <b>x</b>')).toEqual([{ t: 'text', v: '[click](javascript:alert(1)) <b>x</b>' }]);
    expect(parseInline('[mail](mailto:a@b.org)')).toEqual([{ t: 'link', href: 'mailto:a@b.org', c: [{ t: 'text', v: 'mail' }] }]);
    // A bare link, without the full stop that ends the sentence.
    expect(parseInline('See https://example.org/a_b.')).toEqual([
      { t: 'text', v: 'See ' }, { t: 'link', href: 'https://example.org/a_b', c: [{ t: 'text', v: 'https://example.org/a_b' }] }, { t: 'text', v: '.' },
    ]);
  });

  it('leaves stray marks as they are: snake_case, a lone star, unclosed emphasis, escapes', () => {
    expect(parseInline('snake_case_name and 2 * 3 and *open')).toEqual([{ t: 'text', v: 'snake_case_name and 2 * 3 and *open' }]);
    expect(parseInline('\\*not emphasis\\*')).toEqual([{ t: 'text', v: '*not emphasis*' }]);
    expect(parseInline('*a **b** c*')).toEqual([{ t: 'em', c: [{ t: 'text', v: 'a ' }, { t: 'strong', c: [{ t: 'text', v: 'b' }] }, { t: 'text', v: ' c' }] }]);
  });

  it('escapes text so that it reads as itself', () => {
    const title = 'A *bold* [claim] about snake_case';
    expect(parseInline(escapeMarkdown(title))).toEqual([{ t: 'text', v: title }]);
    expect(parseMarkdown(escapeMarkdown('1. Not a list'))[0].t).toBe('p');
  });

  it('counts words the same way in every language', () => {
    expect(countWords("L'économie a crû de 3,5 % en 2023 — a well-known fact.")).toBe(11);
    expect(countWords('  ')).toBe(0);
    expect(countWords('東京 Tokyo')).toBe(2);
  });
});
