// Publishing (lot 9): what a published piece keeps. When its owner publishes, the server
// takes a snapshot: the piece as the editor assembles it, each chart with only the columns
// it draws (after its steps) and a still picture the browser drew, each uploaded picture
// copied. The page is rendered from the snapshot on every visit and never reads the board
// again: a change to the board reaches readers when the owner republishes.

import { layoutOf, type CapsuleDisplay, type Layout } from './layout.ts';
import { rolesOf, type Chart } from './charts.ts';
import { DATA_LIMITS, type Cell, type Column, type Table } from './data.ts';
import { plainText, type MdBlock } from './markdown.ts';
import { annexOf, type Author, figureLabel, figureNumbers, numberedCaption, sectionHeading, type Piece, type PieceBlock, type PieceLang } from './writing.ts';

export const AUDIENCES = [
  { id: 'link', label: 'Anyone with the link', help: 'Search engines are asked not to list it.' },
  { id: 'public', label: 'Public', help: 'Search engines may list it, and link previews show it.' },
  // Lot 5: the same page, for your friends only, signed in, with you named as the author.
  { id: 'friends', label: 'Friends', help: 'Only your friends, signed in. It names you as the author.' },
] as const;
export type Audience = (typeof AUDIENCES)[number]['id'];
export const isAudience = (v: unknown): v is Audience => AUDIENCES.some((a) => a.id === v);

export const PUBLISH_LIMITS = {
  /** Charts sent with one publish. */
  charts: 60,
  /** Rows of one chart's table. */
  rows: 5_000,
  /** Characters of one cell. */
  cell: 500,
  /** One chart's still picture (a PNG). */
  stillBytes: 2 * 1024 * 1024,
  /** What the browser sends for the charts of one publish, under the API's 10 MB body limit. */
  bodyBytes: 9 * 1024 * 1024,
  /** The page's description, for link previews. */
  description: 200,
  slug: 60,
} as const;

/** What is wrong with what the browser sent; the message is for the person. */
export class PublishError extends Error {}

// ---- What a chart publishes -------------------------------------------------------------

/**
 * The columns a chart draws, each once: its roles (only those its kind uses), or every
 * column for a table chart, which shows them all.
 */
export function chartColumns(chart: Chart, table: Pick<Table, 'columns'>): string[] {
  if (chart.kind === 'table') return table.columns.map((c) => c.name);
  const out: string[] = [];
  const add = (name: string) => { if (name && !out.includes(name)) out.push(name); };
  for (const r of rolesOf(chart.kind)) {
    if (r.role === 'y') (r.many ? chart.y : chart.y.slice(0, 1)).forEach(add);
    else if (r.role === 'extra') chart.extra.forEach(add);
    else add(chart[r.role]);
  }
  return out;
}

/** The chart as published: its table is already the result of its steps, so it keeps none. */
export const publishedChart = (chart: Chart): Chart => ({ ...chart, read: {}, steps: [] });

const ISO_DATE = /^\d{4}-\d{2}-\d{2}(T\d{2}:\d{2}(:\d{2}(\.\d{1,3})?)?Z?)?$/;

function cleanCell(v: unknown, type: Column['type']): Cell {
  if (v == null) return null;
  if (type === 'number') {
    if (typeof v !== 'number' || !Number.isFinite(v)) throw new PublishError('A number column holds something else than numbers.');
    return v;
  }
  if (typeof v !== 'string') throw new PublishError('A cell must be text, a number or empty.');
  if (type === 'date' && !ISO_DATE.test(v)) throw new PublishError('A date column holds something else than dates.');
  return v.slice(0, PUBLISH_LIMITS.cell);
}

/**
 * A chart's table as the browser sent it, checked, with only the columns the chart draws.
 * The browser already keeps only those; the server does not take its word for it.
 */
export function cleanPublishedTable(raw: unknown, chart: Chart): Table {
  if (typeof raw !== 'object' || raw === null || Array.isArray(raw)) throw new PublishError('A chart came without its table.');
  const { columns, rows } = raw as { columns?: unknown; rows?: unknown };
  if (!Array.isArray(columns) || !Array.isArray(rows)) throw new PublishError('A chart came without its table.');
  if (columns.length > DATA_LIMITS.columns) throw new PublishError('A chart has too many columns.');
  if (rows.length > PUBLISH_LIMITS.rows) throw new PublishError(`A chart can publish ${PUBLISH_LIMITS.rows} rows at most: filter or group them in its steps.`);
  const cols: Column[] = columns.map((c) => {
    const { name, type } = (c ?? {}) as { name?: unknown; type?: unknown };
    if (typeof name !== 'string' || !name || name.length > DATA_LIMITS.nameChars) throw new PublishError('A column has no name.');
    if (type !== 'number' && type !== 'date' && type !== 'category' && type !== 'text') throw new PublishError('A column has an unknown type.');
    return { name, type };
  });
  const keep = chartColumns(chart, { columns: cols }).map((name) => cols.findIndex((c) => c.name === name)).filter((i) => i >= 0);
  return {
    columns: keep.map((i) => cols[i]),
    rows: rows.map((r) => {
      if (!Array.isArray(r) || r.length !== cols.length) throw new PublishError('A row of a chart does not match its columns.');
      return keep.map((i) => cleanCell(r[i], cols[i].type));
    }),
  };
}

// ---- The snapshot -----------------------------------------------------------------------

/** A figure as published. Captions are Markdown. Files are names in the publication's folder. */
export type PublishedFigure =
  | { kind: 'chart'; chart: Chart; table: Table; caption: string; still: string | null }
  | { kind: 'image'; file: string; alt: string; caption: string }
  /** A picture on another site: linked, not shown, so readers' browsers do not call that site. */
  | { kind: 'link'; href: string; alt: string; caption: string }
  | { kind: 'missing'; alt: string; reason: string };

export type PublishedBlock = {
  blocks: MdBlock[];
  cite: PieceBlock['cite'];
  /** A quote to read out, in a script. */
  readOut: boolean;
  figure: PublishedFigure | null;
  /** Its figure's own width and side (lot 34). Absent when it follows the layout, and on pieces published before. */
  display?: CapsuleDisplay;
};

/** `heading` is '' for a section whose heading is hidden (lot 36). */
export type PublishedSection = { heading: string; blocks: PublishedBlock[] };

export type Snapshot = {
  v: 1;
  title: string;
  /** For link previews and search engines: the opening words. */
  description: string;
  /** A podcast or video script: quotes are marked to be read out. */
  script: boolean;
  sections: PublishedSection[];
  notes: string[];
  references: string[];
  annex: { title: string; entries: { entry: string; where: string }[] };
  words: number;
  /** The picture link previews show: the first chart's still, else the first picture. */
  image: string | null;
  /** The piece's language (lot 6). Absent on pieces published before, which are English. */
  lang?: PieceLang;
  /**
   * The document's styles (lot 26): the page takes its fonts, sizes and colours, not its
   * page settings. Absent on pieces published before, which keep the reader's own look.
   */
  layout?: Layout;
  /** The front matter (lot 36). Absent when there is none, and on pieces published before. */
  /** Lot 37: the authors as a list; a snapshot from lot 36 keeps them as one line of text. */
  front?: { subtitle: string; authors: Author[] | string; abstract: MdBlock[] };
};

/** The opening words of the piece, cut at a word, for a link preview. */
export function describePiece(piece: Piece): string {
  // Lot 36: the abstract, when there is one, says what the piece is about.
  const text = [piece.front?.abstract ?? [], ...piece.sections.flatMap((s) => s.blocks).map((b) => b.blocks)].map((b) => plainText(b)).find((t) => t.trim()) ?? '';
  const flat = text.replace(/\s+/g, ' ').trim();
  if (flat.length <= PUBLISH_LIMITS.description) return flat;
  const cut = flat.slice(0, PUBLISH_LIMITS.description - 1);
  const at = cut.lastIndexOf(' ');
  return `${(at > 80 ? cut.slice(0, at) : cut).replace(/[\s,;:.]+$/, '')}…`;
}

/** The address part after the id: "rents-in-lyon" from "Rents in Lyon". */
export function slugOf(title: string): string {
  return title.normalize('NFKD').replace(/\p{M}/gu, '').replace(/[^a-z0-9]+/gi, '-').replace(/^-|-$/g, '').toLowerCase()
    .slice(0, PUBLISH_LIMITS.slug).replace(/-$/, '') || 'piece';
}

/**
 * The snapshot of a piece (the export view: blocks with nothing to show are left out).
 * `figure` gives each block's figure as published, resolved by the caller (the server
 * checks the tables and copies the files); null leaves it out.
 */
export function snapshotOf(piece: Piece, title: string, figure: (b: PieceBlock) => PublishedFigure | null): Snapshot {
  let image: string | null = null;
  let firstPicture: string | null = null;
  const numbers = figureNumbers(piece);
  const sections = piece.sections.filter((s) => s.blocks.length).map((s) => ({
    heading: s.hidden ? '' : sectionHeading(piece, s),
    blocks: s.blocks.map((b): PublishedBlock => {
      const raw = b.figure ? figure(b) : null;
      // Lot 34: "Figure 2." before its caption, when the layout numbers figures.
      const n = numbers.get(b.capsule.id);
      const label = figureLabel(piece, n);
      const f = !raw ? raw : raw.kind === 'missing' ? (label ? { ...raw, alt: `${label}: ${raw.alt}` } : raw) : { ...raw, caption: numberedCaption(piece, b, n, raw.caption) };
      if (f?.kind === 'chart' && f.still) image ??= f.still;
      if (f?.kind === 'image') firstPicture ??= f.file;
      return { blocks: b.blocks, cite: b.cite, readOut: piece.mode.script && b.readOut, figure: f, ...(b.capsule.display ? { display: b.capsule.display } : {}) };
    }),
  }));
  const annex = annexOf(piece);
  return {
    v: 1,
    title,
    description: describePiece(piece),
    script: piece.mode.script,
    sections,
    notes: piece.notes,
    references: piece.references,
    annex: { title: annex.title, entries: annex.entries.map((e) => ({ entry: e.entry, where: e.where })) },
    words: piece.words,
    image: image ?? firstPicture,
    lang: piece.writing.language,
    layout: layoutOf(piece.writing),
    ...(piece.front.subtitle || piece.front.authors.length || piece.front.abstract.length ? { front: piece.front } : {}),
  };
}

/** Minutes to read, at an ordinary silent-reading pace. */
export const readingMinutes = (words: number) => Math.max(1, Math.round(words / 230));
