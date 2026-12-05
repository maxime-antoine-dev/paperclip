// The piece as Markdown (lot 32): the text of the Markdown export (lot 4), and what AI apps
// read with the connector's read_piece. The figures are the caller's: the export writes
// their files beside the text, the connector names them in words.

import { blocksMarkdown, escapeMarkdown } from './markdown.ts';
import { annexOf, bylineLines, pieceTerms, sectionHeading, type Piece, type PieceBlock } from './writing.ts';

const mdHeading = (s: string) => s.replace(/[\\`*_[\]]/g, (c) => `\\${c}`);

export type PieceMarkdownOptions = {
  /** One section only (a topic id): its text and its notes, without the references. */
  section?: string;
  /** Each block after a comment naming its capsule, for an AI that changes them. */
  capsuleIds?: boolean;
};

/**
 * The piece as Markdown: the title, each section with its blocks (the figure first, as the
 * caller writes it, then the text with its citation), the references, the annex, and the
 * notes as `[^n]` at the end, numbered as in the piece.
 */
export function pieceMarkdown(piece: Piece, title: string, figure: (b: PieceBlock) => string | null, opts: PieceMarkdownOptions = {}): string {
  const out: string[] = opts.section ? [] : [`# ${mdHeading(title)}`];
  const terms = pieceTerms(piece.writing.language);
  // Lot 36: the front matter, under the title.
  if (!opts.section) {
    const f = piece.front;
    if (f.subtitle) out.push(`*${escapeMarkdown(f.subtitle)}*`);
    // Lot 37: the names, then each affiliation in italics.
    const [names, ...places] = bylineLines(f.authors, terms.and);
    if (names) out.push(escapeMarkdown(names), ...places.map((p) => `*${escapeMarkdown(p)}*`));
    if (f.abstract.length) out.push(`## ${mdHeading(terms.abstract)}`, blocksMarkdown(f.abstract, 1));
  }
  for (const s of piece.sections) {
    if (!s.blocks.length || (opts.section && s.topic.id !== opts.section)) continue;
    // Lot 36: a hidden heading runs on from the section before (named in a comment for an AI).
    if (!s.hidden) out.push(`## ${mdHeading(sectionHeading(piece, s))}`);
    else if (opts.capsuleIds) out.push(`<!-- section ${s.topic.id}, its heading hidden -->`);
    for (const b of s.blocks) {
      if (opts.capsuleIds) out.push(`<!-- capsule ${b.capsule.id} -->`);
      const f = figure(b);
      if (f) out.push(f);
      if (!b.blocks.length) continue;
      // Written back from the assembled text: notes as [^n], numbered with the citations' (lot 27).
      const text = blocksMarkdown(b.blocks, 1);
      const cite = !b.cite ? '' : 'note' in b.cite ? `[^${b.cite.note}]` : ` ${b.cite.mark}`;
      // The marker is a paragraph of its own, so a quote written as "> …" stays a quote.
      if (piece.mode.script && b.readOut) out.push(`**[${terms.readOut}]**`);
      out.push(`${text}${cite}`);
    }
  }
  if (!opts.section) {
    if (piece.references.length) out.push(`## ${terms.references}`, piece.references.map((r) => `- ${r}`).join('\n'));
    if (piece.annex.length) {
      const a = annexOf(piece);
      out.push(`## ${a.title}`, a.entries.map((e) => `- ${e.entry} ${escapeMarkdown(e.where)}`).join('\n'));
    }
  }
  // A section's notes are those it calls; the whole piece has them all.
  const called = opts.section ? new Set([...out.join('\n').matchAll(/\[\^(\d+)\]/g)].map((m) => Number(m[1]))) : null;
  const notes = piece.notes.map((note, i) => [i + 1, note] as const).filter(([n]) => !called || called.has(n));
  if (notes.length) out.push(notes.map(([n, note]) => `[^${n}]: ${note}`).join('\n'));
  return `${out.join('\n\n')}\n`;
}
