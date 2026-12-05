// The written text of a capsule (lot 4) is a small Markdown: paragraphs, *emphasis*,
// **strong**, [links](https://...), bare links, > quotes, - and 1. lists, ## headings and
// ### smaller ones (lot 27, which made `##` a level of its own), and ^[notes] at the foot of
// the page (lot 27), and {fig:<capsule id>} and {sec:<topic id>} cross-references (lot 36),
// which an assembled piece turns into "Figure 3" and "Section 4". It is parsed here into a tree, and every output (the reading view, Word, the
// print view, a published page later) renders that tree. No output takes HTML from an
// author: the tree has no node for it, and a link is only ever http(s) or mailto.

export type Inline =
  | { t: 'text'; v: string }
  | { t: 'em'; c: Inline[] }
  | { t: 'strong'; c: Inline[] }
  | { t: 'link'; href: string; c: Inline[] }
  | { t: 'br' }
  /** A note of the author's, written ^[like this] (lot 27). Never inside another note. */
  | { t: 'note'; c: Inline[] }
  /** Where an assembled piece put a note: its number among the piece's notes (lot 27, assemblePiece). */
  | { t: 'ref'; n: number }
  /**
   * A cross-reference (lot 36), written {fig:<capsule id>} or {sec:<topic id>}. An assembled
   * piece replaces it with its words ("Figure 3"), so outputs never meet one there.
   */
  | { t: 'xref'; kind: 'fig' | 'sec'; id: string };

export type MdBlock =
  | { t: 'p'; c: Inline[] }
  /** `##` is a heading 2, `###` (and smaller) a heading 3; before lot 27 every heading read as a 3. */
  | { t: 'h'; level: 2 | 3; c: Inline[] }
  | { t: 'quote'; c: Inline[] }
  | { t: 'list'; ordered: boolean; items: Inline[][] };

const ESCAPABLE = '\\`*_{}[]()#+-.!>~|^';
const SAFE_HREF = /^(https?:\/\/|mailto:)[^\s<>"]+$/i;
const BARE_LINK = /^https?:\/\/[^\s<>"]+/i;
/** A cross-reference (lot 36): {fig:c-015} or {sec:t-method}, ids as model.ts makes them. */
const XREF = /^\{(fig|sec):([a-z0-9][a-z0-9-]{1,63})\}/;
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

/** Where the bracket opened before `from` closes, brackets inside counted, or -1. */
function bracketEnd(s: string, from: number): number {
  let depth = 1;
  for (let j = from; j < s.length; j++) {
    if (s[j] === '\\') { j += 1; continue; }
    if (s[j] === '[') depth += 1;
    else if (s[j] === ']' && --depth === 0) return j;
  }
  return -1;
}

export function parseInline(s: string, inNote = false): Inline[] {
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
      if (end > 0) { flush(); out.push({ t: 'strong', c: parseInline(s.slice(i + 2, end), inNote) }); i = end + 2; continue; }
    }
    if (ch === '*' || ch === '_') {
      const end = delimited(s, i, ch);
      if (end > 0) { flush(); out.push({ t: 'em', c: parseInline(s.slice(i + 1, end), inNote) }); i = end + 1; continue; }
    }
    // A note (lot 27): ^[text], with links and emphasis inside, not another note.
    if (ch === '^' && s[i + 1] === '[' && !inNote) {
      const close = bracketEnd(s, i + 2);
      if (close > i + 2 && s.slice(i + 2, close).trim()) {
        flush();
        out.push({ t: 'note', c: parseInline(s.slice(i + 2, close).trim(), true) });
        i = close + 1;
        continue;
      }
    }
    if (ch === '{') {
      const m = XREF.exec(s.slice(i, i + 72));
      if (m) { flush(); out.push({ t: 'xref', kind: m[1] as 'fig' | 'sec', id: m[2] }); i += m[0].length; continue; }
    }
    if (ch === '[') {
      const close = closer(s, i + 1, ']');
      if (close > i + 1 && s[close + 1] === '(') {
        const paren = s.indexOf(')', close + 2);
        const href = paren > 0 ? s.slice(close + 2, paren).trim() : '';
        if (SAFE_HREF.test(href)) {
          flush();
          out.push({ t: 'link', href, c: parseInline(s.slice(i + 1, close), inNote) });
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
const HEADING = /^\s{0,3}(#{1,6})\s+(.*?)\s*#*\s*$/;

/** The blocks of a text. Blank lines separate paragraphs; one line break stays a line break. */
export function parseMarkdown(text: string): MdBlock[] {
  const lines = text.replace(/\r\n?/g, '\n').split('\n');
  const out: MdBlock[] = [];
  let i = 0;
  while (i < lines.length) {
    const line = lines[i];
    if (!line.trim()) { i += 1; continue; }
    const h = HEADING.exec(line);
    if (h) { out.push({ t: 'h', level: h[1].length <= 2 ? 2 : 3, c: parseInline(h[2]) }); i += 1; continue; }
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

/** The words of inline text; a note's words are not the text's (lot 27). */
export function inlineText(c: readonly Inline[]): string {
  return c.map((n) => (n.t === 'text' ? n.v : n.t === 'br' ? '\n' : n.t === 'note' || n.t === 'ref' ? '' : n.t === 'xref' ? `{${n.kind}:${n.id}}` : inlineText(n.c))).join('');
}

/** Inline nodes back to Markdown (lot 27: a note's text, for the piece's list of notes). */
export function inlineMarkdown(c: readonly Inline[]): string {
  return c.map((n): string => {
    switch (n.t) {
      // A brace that would read as a cross-reference (lot 36) is escaped too.
      case 'text': return n.v.replace(/[\\`*_[\]^]/g, (ch) => `\\${ch}`).replace(/\{(?=(fig|sec):)/g, '\\{');
      case 'br': return '\n';
      case 'em': return `*${inlineMarkdown(n.c)}*`;
      case 'strong': return `**${inlineMarkdown(n.c)}**`;
      case 'link': return `[${inlineMarkdown(n.c)}](${n.href})`;
      case 'note': return `^[${inlineMarkdown(n.c)}]`;
      case 'ref': return `[^${n.n}]`;
      case 'xref': return `{${n.kind}:${n.id}}`;
    }
  }).join('');
}

/**
 * Blocks back to Markdown (lot 27): a piece's text for its Markdown export, a note's number
 * as [^n]. Headings go `depth` levels down, under the export's own section headings.
 */
export function blocksMarkdown(blocks: readonly MdBlock[], depth = 0): string {
  const lead = (s: string) => s.replace(/^(\s*)([#>]|[-+]\s|\d+[.)]\s)/, '$1\\$2');
  return blocks.map((b) => {
    switch (b.t) {
      case 'p': return lead(inlineMarkdown(b.c));
      case 'h': return `${'#'.repeat(b.level + depth)} ${inlineMarkdown(b.c)}`;
      case 'quote': return inlineMarkdown(b.c).split('\n').map((l) => `> ${l}`).join('\n');
      case 'list': return b.items.map((it, i) => `${b.ordered ? `${i + 1}.` : '-'} ${lead(inlineMarkdown(it))}`).join('\n');
    }
  }).join('\n\n');
}

/** The notes written in some blocks, in reading order (lot 27). */
export function notesIn(blocks: readonly MdBlock[]): Inline[][] {
  const out: Inline[][] = [];
  const walk = (nodes: readonly Inline[]) => {
    for (const n of nodes) {
      if (n.t === 'note') out.push(n.c);
      else if (n.t === 'em' || n.t === 'strong' || n.t === 'link') walk(n.c);
    }
  };
  for (const b of blocks) {
    if (b.t === 'list') b.items.forEach(walk); else walk(b.c);
  }
  return out;
}

/** The cross-references written in some blocks, notes included (lot 36). */
export function xrefsIn(blocks: readonly MdBlock[]): { kind: 'fig' | 'sec'; id: string }[] {
  const out: { kind: 'fig' | 'sec'; id: string }[] = [];
  const walk = (nodes: readonly Inline[]) => {
    for (const n of nodes) {
      if (n.t === 'xref') out.push({ kind: n.kind, id: n.id });
      else if (n.t === 'em' || n.t === 'strong' || n.t === 'link' || n.t === 'note') walk(n.c);
    }
  };
  for (const b of blocks) {
    if (b.t === 'list') b.items.forEach(walk); else walk(b.c);
  }
  return out;
}

/** Each cross-reference replaced by its words (lot 36), notes included. */
export function resolveXrefs(blocks: readonly MdBlock[], words: (kind: 'fig' | 'sec', id: string) => string): MdBlock[] {
  const swap = (nodes: readonly Inline[]): Inline[] => nodes.map((n): Inline => {
    if (n.t === 'xref') return { t: 'text', v: words(n.kind, n.id) };
    if (n.t === 'em' || n.t === 'strong' || n.t === 'link' || n.t === 'note') return { ...n, c: swap(n.c) };
    return n;
  });
  // Neighbouring texts are joined, as the parser leaves them.
  const join = (nodes: Inline[]): Inline[] => nodes.reduce<Inline[]>((acc, n) => {
    const last = acc[acc.length - 1];
    if (n.t === 'text' && last?.t === 'text') acc[acc.length - 1] = { t: 'text', v: last.v + n.v };
    else acc.push(n);
    return acc;
  }, []);
  const fix = (nodes: readonly Inline[]) => join(swap(nodes));
  return blocks.map((b) => (b.t === 'list' ? { ...b, items: b.items.map(fix) } : { ...b, c: fix(b.c) }));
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
  return s.replace(/[\\`*_[\]^]/g, (c) => `\\${c}`).replace(/\{(?=(fig|sec):)/g, '\\{').replace(/^(\s*)([#>]|[-+]\s|\d+[.)]\s)/, '$1\\$2');
}
