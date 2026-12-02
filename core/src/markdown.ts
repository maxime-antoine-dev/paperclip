// The written text of a capsule (lot 4) is a small Markdown: paragraphs, *emphasis*,
// **strong**, [links](https://...), bare links, > quotes, - and 1. lists, and ### small
// headings. It is parsed here into a tree, and every output (the reading view, Word, the
// print view, a published page later) renders that tree. No output takes HTML from an
// author: the tree has no node for it, and a link is only ever http(s) or mailto.

export type Inline =
  | { t: 'text'; v: string }
  | { t: 'em'; c: Inline[] }
  | { t: 'strong'; c: Inline[] }
  | { t: 'link'; href: string; c: Inline[] }
  | { t: 'br' };

export type MdBlock =
  | { t: 'p'; c: Inline[] }
  | { t: 'h'; c: Inline[] }
  | { t: 'quote'; c: Inline[] }
  | { t: 'list'; ordered: boolean; items: Inline[][] };

const ESCAPABLE = '\\`*_{}[]()#+-.!>~|';
const SAFE_HREF = /^(https?:\/\/|mailto:)[^\s<>"]+$/i;
const BARE_LINK = /^https?:\/\/[^\s<>"]+/i;
const isWordChar = (c: string | undefined) => c != null && /[\p{L}\p{N}]/u.test(c);

/** Where the delimiter `d` closes, from `from` on, or -1. Escapes and nested `**` are skipped. */
function closer(s: string, from: number, d: string): number {
  for (let j = from; j < s.length; j++) {
    if (s[j] === '\\') { j += 1; continue; }
    if (d.length === 1 && d !== ']' && s.startsWith(d + d, j)) {
      // A strong run inside an emphasis: jump over it whole.
      const end = closer(s, j + 2, d + d);
      if (end < 0) return -1;
      j = end + 1;
      continue;
    }
    if (s.startsWith(d, j)) return j;
  }
  return -1;
}

/** Emphasis and strong need text that does not start or end with a space; `_` also needs word edges. */
function delimited(s: string, i: number, d: string): number {
  const end = closer(s, i + d.length, d);
  if (end <= i + d.length) return -1;
  const inner = s.slice(i + d.length, end);
  if (/^\s|\s$/.test(inner)) return -1;
  if (d[0] === '_' && (isWordChar(s[i - 1]) || isWordChar(s[end + d.length]))) return -1;
  return end;
}

export function parseInline(s: string): Inline[] {
  const out: Inline[] = [];
  let buf = '';
  const flush = () => {
    if (!buf) return;
    const last = out[out.length - 1];
    if (last?.t === 'text') last.v += buf; else out.push({ t: 'text', v: buf });
    buf = '';
  };
  let i = 0;
  while (i < s.length) {
    const ch = s[i];
    if (ch === '\\' && i + 1 < s.length && ESCAPABLE.includes(s[i + 1])) { buf += s[i + 1]; i += 2; continue; }
    if (ch === '\n') { flush(); out.push({ t: 'br' }); i += 1; continue; }
    if ((ch === '*' || ch === '_') && s[i + 1] === ch) {
      const end = delimited(s, i, ch + ch);
      if (end > 0) { flush(); out.push({ t: 'strong', c: parseInline(s.slice(i + 2, end)) }); i = end + 2; continue; }
    }
    if (ch === '*' || ch === '_') {
      const end = delimited(s, i, ch);
      if (end > 0) { flush(); out.push({ t: 'em', c: parseInline(s.slice(i + 1, end)) }); i = end + 1; continue; }
    }
    if (ch === '[') {
      const close = closer(s, i + 1, ']');
      if (close > i + 1 && s[close + 1] === '(') {
        const paren = s.indexOf(')', close + 2);
        const href = paren > 0 ? s.slice(close + 2, paren).trim() : '';
        if (SAFE_HREF.test(href)) {
          flush();
          out.push({ t: 'link', href, c: parseInline(s.slice(i + 1, close)) });
          i = paren + 1;
          continue;
        }
      }
    }
    if ((ch === 'h' || ch === 'H') && !isWordChar(s[i - 1])) {
      const m = BARE_LINK.exec(s.slice(i));
      if (m) {
        // A sentence's full stop or closing bracket is not part of the link.
        const href = m[0].replace(/[.,;:!?)\]'"]+$/, '');
        flush();
        out.push({ t: 'link', href, c: [{ t: 'text', v: href }] });
        i += href.length;
        continue;
      }
    }
    buf += ch;
    i += 1;
  }
  flush();
  return out;
}

const LIST_ITEM = /^\s{0,3}([-*+]|\d{1,9}[.)])\s+(.*)$/;
const QUOTE = /^\s{0,3}>\s?(.*)$/;
const HEADING = /^\s{0,3}#{1,6}\s+(.*?)\s*#*\s*$/;

/** The blocks of a text. Blank lines separate paragraphs; one line break stays a line break. */
export function parseMarkdown(text: string): MdBlock[] {
  const lines = text.replace(/\r\n?/g, '\n').split('\n');
  const out: MdBlock[] = [];
  let i = 0;
  while (i < lines.length) {
    const line = lines[i];
    if (!line.trim()) { i += 1; continue; }
    const h = HEADING.exec(line);
    if (h) { out.push({ t: 'h', c: parseInline(h[1]) }); i += 1; continue; }
    if (QUOTE.test(line)) {
      const quoted: string[] = [];
      while (i < lines.length && QUOTE.test(lines[i])) { quoted.push(QUOTE.exec(lines[i])![1]); i += 1; }
      out.push({ t: 'quote', c: parseInline(quoted.join('\n').trim()) });
      continue;
    }
    const li = LIST_ITEM.exec(line);
    if (li) {
      const ordered = /\d/.test(li[1]);
      const items: string[] = [];
      while (i < lines.length && lines[i].trim()) {
        const m = LIST_ITEM.exec(lines[i]);
        if (m && /\d/.test(m[1]) === ordered) items.push(m[2]);
        else if (m || QUOTE.test(lines[i]) || HEADING.test(lines[i])) break;
        else items[items.length - 1] += `\n${lines[i].trim()}`;
        i += 1;
      }
      out.push({ t: 'list', ordered, items: items.map((x) => parseInline(x.trim())) });
      continue;
    }
    const para: string[] = [];
    while (i < lines.length && lines[i].trim() && !QUOTE.test(lines[i]) && !LIST_ITEM.test(lines[i]) && !HEADING.test(lines[i])) {
      para.push(lines[i].trim());
      i += 1;
    }
    out.push({ t: 'p', c: parseInline(para.join('\n')) });
  }
  return out;
}

export function inlineText(c: readonly Inline[]): string {
  return c.map((n) => (n.t === 'text' ? n.v : n.t === 'br' ? '\n' : inlineText(n.c))).join('');
}

/** The words a reader sees, without the marks: for counting, and for an AI. */
export function plainText(blocks: readonly MdBlock[]): string {
  return blocks.map((b) => (b.t === 'list' ? b.items.map((x) => `- ${inlineText(x)}`).join('\n') : inlineText(b.c))).join('\n\n');
}

/**
 * Words, the way a word count in a text editor counts them: runs of letters or digits,
 * with apostrophes and hyphens inside a word. The same in every language and locale.
 */
export function countWords(text: string): number {
  return text.match(/[\p{L}\p{N}]+(?:['’\-‐][\p{L}\p{N}]+)*/gu)?.length ?? 0;
}

/** Text that reads as itself in Markdown: a title with a star or an underscore stays plain. */
export function escapeMarkdown(s: string): string {
  return s.replace(/[\\`*_[\]]/g, (c) => `\\${c}`).replace(/^(\s*)([#>]|[-+]\s|\d+[.)]\s)/, '$1\\$2');
}
