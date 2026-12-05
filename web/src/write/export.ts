// Exports of the piece (lot 4), built in the browser from the same assembled piece the
// editor shows: Word (.docx, with real footnotes), Markdown (a .zip when it has figures)
// and the figures a print view needs for a PDF. Charts are drawn here, in the light theme,
// from their data; uploaded pictures are fetched from the project. Nothing is sent anywhere.

import { drawChart } from '@paperclip/core/chart-option';
import { sourceCaption, sourceLabel } from '@paperclip/core/charts';
import { tableToCsv } from '@paperclip/core/data';
import { escapeMarkdown, parseInline, type Inline, type MdBlock } from '@paperclip/core/markdown';
import { pieceMarkdown } from '@paperclip/core/piece-markdown';
import { fontFile, fontOf, type FontId } from '@paperclip/core/fonts';
import { figureDisplay, layoutFonts, layoutOf, pageLine, PAGE_SIZES, PAPER_INK, type CapsuleDisplay, type TextKind } from '@paperclip/core/layout';
import type { Board } from '@paperclip/core/model';
import { annexOf, assemblePiece, bylineOf, figureLabel, figureNumbers, numberedCaption, pieceTerms, sectionHeading, type CiteSource, type Piece, type PieceBlock } from '@paperclip/core/writing';
import { isDataSource, loadDocumentBytes, prepare, type Via } from '../charts/dataset.ts';
import { download, pngOf, svgOf } from '../charts/echarts.ts';
import { lightChartTheme } from '../charts/theme.ts';
import { imageUrl } from '../lib/sync.ts';
import { woffToSfnt } from './woff.ts';
import { client, shareHeaders, unwrap } from '../server/client.ts';
import type { AnySource } from '../server/library.ts';

export type ExportContext = {
  board: Board;
  title: string;
  cites: ReadonlyMap<string, CiteSource>;
  sources: ReadonlyMap<string, AnySource>;
  projectId: string;
  share: string | null;
  via: (sourceId: string) => Via;
};

/** A figure, ready for a document: a picture, a table or a number, a link, or why it is missing. Captions are Markdown. */
export type Figure =
  | { kind: 'picture'; bytes: Uint8Array; type: 'png' | 'jpg' | 'gif'; ext: string; width: number; height: number; alt: string; caption: string; csv?: string }
  | { kind: 'table'; title: string; columns: string[]; rows: string[][]; caption: string }
  | { kind: 'number'; title: string; value: string; label: string; caption: string }
  | { kind: 'link'; href: string; alt: string; caption: string }
  | { kind: 'missing'; alt: string; reason: string };

/** A chart picture, as the downloads draw it. */
const CHART = { width: 960, height: 600 };
/** The widest a picture is in a document, in pixels at 96 to the inch (the text width of A4). */
const PAGE_WIDTH = 600;
/** Pictures are fetched a few at a time. */
const AT_ONCE = 3;

export const fileSlug = (s: string) =>
  s.normalize('NFKD').replace(/\p{M}/gu, '').replace(/[^a-z0-9]+/gi, '-').replace(/^-|-$/g, '').toLowerCase().slice(0, 60) || 'piece';

/** The piece as an export sees it: only blocks with text or a figure. */
export const exportedPiece = (ctx: ExportContext) => assemblePiece(ctx.board, ctx.cites);

// ---- Figures ------------------------------------------------------------------------------

async function pictureSize(blob: Blob): Promise<{ width: number; height: number; img: HTMLImageElement; url: string }> {
  const url = URL.createObjectURL(blob);
  const img = new Image();
  try {
    await new Promise<void>((resolve, reject) => {
      img.onload = () => resolve();
      img.onerror = () => reject(new Error('The picture could not be read.'));
      img.src = url;
    });
  } catch (e) {
    URL.revokeObjectURL(url);
    throw e;
  }
  return { width: img.naturalWidth || 1, height: img.naturalHeight || 1, img, url };
}

/** A picture Word reads: PNG, JPEG or GIF as they are; WebP and AVIF redrawn as PNG. */
async function wordPicture(blob: Blob): Promise<{ bytes: Uint8Array; type: 'png' | 'jpg' | 'gif'; ext: string; width: number; height: number }> {
  const { width, height, img, url } = await pictureSize(blob);
  try {
    const direct = ({ 'image/png': 'png', 'image/jpeg': 'jpg', 'image/gif': 'gif' } as const)[blob.type as 'image/png'];
    if (direct) return { bytes: new Uint8Array(await blob.arrayBuffer()), type: direct, ext: direct, width, height };
    const canvas = document.createElement('canvas');
    canvas.width = width;
    canvas.height = height;
    const g = canvas.getContext('2d');
    if (!g) throw new Error('The picture could not be drawn.');
    g.drawImage(img, 0, 0);
    const png = await new Promise<Blob>((resolve, reject) => canvas.toBlob((b) => (b ? resolve(b) : reject(new Error('The picture could not be drawn.'))), 'image/png'));
    return { bytes: new Uint8Array(await png.arrayBuffer()), type: 'png', ext: 'png', width, height };
  } finally {
    URL.revokeObjectURL(url);
  }
}

async function chartFigure(b: PieceBlock, ctx: ExportContext): Promise<Figure> {
  const c = b.capsule;
  const chart = c.chart!;
  const alt = chart.title || c.title;
  const source = c.sourceId ? ctx.sources.get(c.sourceId) : undefined;
  if (!source || !isDataSource(source) || !source.file) return { kind: 'missing', alt, reason: 'Its data is not available.' };
  const bytes = await loadDocumentBytes(source, ctx.via(source.id));
  const prepared = prepare(bytes, source.file, chart.read, chart.steps);
  if (!prepared.ok) return { kind: 'missing', alt, reason: prepared.error };
  const theme = lightChartTheme();
  const caption = sourceCaption(chart, sourceLabel(source));
  const drawn = drawChart(chart, prepared.table, theme, { titles: true, caption });
  switch (drawn.type) {
    case 'problems': return { kind: 'missing', alt, reason: drawn.problems[0] ?? 'The chart cannot be drawn.' };
    case 'table': return { kind: 'table', title: chart.title, columns: drawn.columns.map((x) => x.name), rows: drawn.rows, caption: escapeMarkdown(caption) };
    case 'number': return { kind: 'number', title: chart.title, value: drawn.value, label: [drawn.label, drawn.change].filter(Boolean).join(' · '), caption: escapeMarkdown(caption) };
    case 'echarts': {
      // The title and the source are drawn in the picture, as in a download.
      const svg = await svgOf({ ...drawn.option, backgroundColor: theme.surface }, CHART.width, CHART.height);
      const png = await pngOf(svg, CHART.width, CHART.height);
      // The table it draws goes with it (a Markdown export keeps it beside the picture).
      return { kind: 'picture', bytes: new Uint8Array(await png.arrayBuffer()), type: 'png', ext: 'png', width: CHART.width, height: CHART.height, alt, caption: '', csv: tableToCsv(prepared.table) };
    }
  }
}

async function imageFigure(b: PieceBlock, ctx: ExportContext): Promise<Figure> {
  const c = b.capsule;
  const caption = b.figure?.caption ?? '';
  const url = imageUrl(c.image, ctx.projectId, ctx.share);
  if (!url) return { kind: 'missing', alt: c.title, reason: 'The picture was never uploaded.' };
  // A picture on another site is linked: the browser may not read it (it would need CORS).
  if (!c.image.startsWith('file:')) return { kind: 'link', href: url, alt: c.title, caption };
  const blob = await unwrap(client.GET('/api/projects/{id}/files/{fileId}', {
    params: { path: { id: ctx.projectId, fileId: c.image.slice(5) } }, headers: shareHeaders(ctx.share), parseAs: 'blob',
  })) as Blob;
  const p = await wordPicture(blob);
  return { kind: 'picture', ...p, alt: c.title, caption };
}

/**
 * Figures drawn before, by capsule id, with what they were drawn from (lot 36): a preview
 * that follows changes draws again only the figures that changed.
 */
export type FigureCache = Map<string, { key: string; figure: Figure }>;

/** What a figure is drawn from: a change to any of it draws it again. */
const figureKey = (b: PieceBlock, ctx: ExportContext) => JSON.stringify([
  b.figure?.kind, b.figure?.caption, b.capsule.image, b.capsule.chart ?? null, b.capsule.sourceId ?? '',
  b.capsule.sourceId ? ctx.sources.get(b.capsule.sourceId)?.file ?? null : null,
  // The chart's source line and the alt text are drawn from these too.
  b.capsule.title, b.capsule.sourceId && ctx.sources.get(b.capsule.sourceId) ? sourceLabel(ctx.sources.get(b.capsule.sourceId)!) : '',
]);

/** Every figure of the piece, by capsule id. One that fails says why, in the document. */
export async function loadFigures(piece: Piece, ctx: ExportContext, cache?: FigureCache): Promise<Map<string, Figure>> {
  const todo = piece.sections.flatMap((s) => s.blocks).filter((b) => b.figure);
  const numbers = figureNumbers(piece);
  const out = new Map<string, Figure>();
  let next = 0;
  const worker = async () => {
    while (next < todo.length) {
      const b = todo[next++];
      try {
        const key = figureKey(b, ctx);
        const was = cache?.get(b.capsule.id);
        const f = was?.key === key ? was.figure : b.figure!.kind === 'chart' ? await chartFigure(b, ctx) : await imageFigure(b, ctx);
        cache?.set(b.capsule.id, { key, figure: f });
        // Lot 34: "Figure 2." before the caption, when the layout numbers figures; every output reads it from here.
        const n = numbers.get(b.capsule.id);
        const label = figureLabel(piece, n);
        out.set(b.capsule.id, f.kind === 'missing' ? (label ? { ...f, alt: `${label}: ${f.alt}` } : f) : { ...f, caption: numberedCaption(piece, b, n, f.caption) });
      } catch (e) {
        out.set(b.capsule.id, { kind: 'missing', alt: b.capsule.title, reason: e instanceof Error ? e.message : 'It could not be drawn.' });
      }
    }
  };
  await Promise.all(Array.from({ length: Math.min(AT_ONCE, todo.length) }, worker));
  return out;
}

// ---- Markdown -----------------------------------------------------------------------------

const mdHeading = (s: string) => s.replace(/[\\`*_[\]]/g, (c) => `\\${c}`);

function markdownTable(f: Extract<Figure, { kind: 'table' }>): string {
  const cell = (s: string) => s.replace(/\|/g, '\\|').replace(/\s+/g, ' ');
  return [
    `| ${f.columns.map(cell).join(' | ')} |`,
    `|${f.columns.map(() => ' --- ').join('|')}|`,
    ...f.rows.map((r) => `| ${r.map(cell).join(' | ')} |`),
  ].join('\n');
}

/**
 * The piece as Markdown, with its figures' files (figures/…) for the zip. The text is
 * core's `pieceMarkdown` (lot 32, shared with AI apps' read_piece); the figures are here.
 */
export function toMarkdown(piece: Piece, title: string, figures: ReadonlyMap<string, Figure>): { text: string; files: Record<string, Uint8Array> } {
  const files: Record<string, Uint8Array> = {};
  let n = 0;
  const text = pieceMarkdown(piece, title, (b) => {
    const f = figures.get(b.capsule.id);
    if (!f) return null;
    if (f.kind === 'picture') {
      const name = `figures/figure-${++n}`;
      files[`${name}.${f.ext}`] = f.bytes;
      if (f.csv != null) files[`${name}.csv`] = new TextEncoder().encode(f.csv);
      return `![${escapeMarkdown(f.alt)}](${name}.${f.ext})${f.caption ? `\n${f.caption}` : ''}${f.csv != null ? `\n[The data](${name}.csv)` : ''}`;
    }
    if (f.kind === 'link') return `![${escapeMarkdown(f.alt)}](${f.href})${f.caption ? `\n${f.caption}` : ''}`;
    if (f.kind === 'table') return [f.title ? `**${mdHeading(f.title)}**` : '', markdownTable(f), f.caption].filter(Boolean).join('\n\n');
    if (f.kind === 'number') return [f.title ? `**${mdHeading(f.title)}**` : '', `**${f.value}** ${escapeMarkdown(f.label)}`, f.caption].filter(Boolean).join('\n\n');
    return `*[${escapeMarkdown(f.alt)}: ${escapeMarkdown(f.reason)}]*`;
  });
  return { text, files };
}

// ---- Word ---------------------------------------------------------------------------------

type Docx = typeof import('docx');
type Style = { bold?: boolean; italics?: boolean; style?: string };

/** A font's four faces, as TrueType, for Word to embed (lot 26). Faces that cannot be fetched are left out. */
async function embeddedFont(id: FontId): Promise<{ name: string; data: Uint8Array; bold?: Uint8Array; italic?: Uint8Array; boldItalic?: Uint8Array } | null> {
  const face = async (bold: boolean, italic: boolean) => {
    try {
      const res = await fetch(fontFile(id, bold, italic, 'woff'));
      return res.ok ? await woffToSfnt(new Uint8Array(await res.arrayBuffer())) : undefined;
    } catch {
      return undefined;
    }
  };
  const [data, bold, italic, boldItalic] = await Promise.all([face(false, false), face(true, false), face(false, true), face(true, true)]);
  return data ? { name: fontOf(id).family, data, bold, italic, boldItalic } : null;
}

const TWIPS_PER_PT = 20;
const TWIPS_PER_MM = 1440 / 25.4;

async function toDocx(piece: Piece, title: string, figures: ReadonlyMap<string, Figure>): Promise<Blob> {
  const d: Docx = await import('docx');
  type Child = InstanceType<Docx['TextRun']> | InstanceType<Docx['ExternalHyperlink']> | InstanceType<Docx['FootnoteReferenceRun']> | InstanceType<Docx['ImageRun']>;
  type Part = InstanceType<Docx['Paragraph']> | InstanceType<Docx['Table']> | InstanceType<Docx['TableOfContents']>;
  const layout = layoutOf(piece.writing);
  const terms = pieceTerms(piece.writing.language);

  // ---- The style sheet, as Word styles (lot 26) ----
  const ALIGN = { left: d.AlignmentType.LEFT, center: d.AlignmentType.CENTER, right: d.AlignmentType.RIGHT, justify: d.AlignmentType.JUSTIFIED };
  const run = (k: TextKind) => {
    const st = layout.styles[k];
    return {
      font: fontOf(st.font).family, size: Math.round(st.size * 2), bold: st.bold, italics: st.italic,
      ...(st.underline ? { underline: {} } : {}), color: (st.color || PAPER_INK).slice(1), allCaps: st.caps === 'all', smallCaps: st.caps === 'small',
    };
  };
  const paragraph = (k: TextKind) => {
    const st = layout.styles[k];
    const indent = Math.round(st.indent * TWIPS_PER_PT);
    // Lot 34: the first line further in (the references keep their hanging indent).
    const firstLine = k === 'references' ? 0 : Math.round(st.firstLine * TWIPS_PER_PT);
    const left = indent && k !== 'list' ? { left: indent } : {};
    return {
      alignment: ALIGN[st.align],
      spacing: { before: Math.round(st.spaceBefore * TWIPS_PER_PT), after: Math.round(st.spaceAfter * TWIPS_PER_PT), line: Math.round(st.lineHeight * 240), lineRule: d.LineRuleType.AUTO },
      ...(k === 'references' ? { indent: { left: indent, hanging: indent } } : indent || firstLine ? { indent: { ...left, ...(firstLine ? { firstLine } : {}) } } : {}),
    };
  };
  const named = (id: string, name: string, k: TextKind) => ({ id, name, basedOn: 'Normal', next: 'Normal', quickFormat: true, run: run(k), paragraph: paragraph(k) });
  const paragraphStyles = [
    named('Title', 'Title', 'title'), named('Heading1', 'Heading 1', 'h1'), named('Heading2', 'Heading 2', 'h2'), named('Heading3', 'Heading 3', 'h3'),
    named('Quote', 'Quote', 'quote'), named('ListParagraph', 'List Paragraph', 'list'), named('Caption', 'Caption', 'caption'),
    named('FootnoteText', 'footnote text', 'note'), named('References', 'References', 'references'),
    named('Header', 'header', 'header'), named('Footer', 'footer', 'footer'),
    // The contents' own title: a heading's look, without being listed in the contents.
    named('ContentsTitle', 'Contents Title', 'h1'),
    // Lots 36 and 37: the front matter, each part in its own text type.
    named('Subtitle', 'Subtitle', 'subtitle'), named('Authors', 'Authors', 'authors'),
    named('Affiliation', 'Affiliation', 'affiliation'), named('Abstract', 'Abstract', 'abstract'),
  ];

  const runs = (nodes: readonly Inline[], f: Style = {}): Child[] => nodes.flatMap((n): Child[] => {
    switch (n.t) {
      case 'text': return [new d.TextRun({ text: n.v, ...f })];
      case 'br': return [new d.TextRun({ text: '', break: 1 })];
      case 'em': return runs(n.c, { ...f, italics: true });
      case 'strong': return runs(n.c, { ...f, bold: true });
      case 'link': return [new d.ExternalHyperlink({ link: n.href, children: runs(n.c, { ...f, style: 'Hyperlink' }) as InstanceType<Docx['TextRun']>[] })];
      // Lot 27: a note of the author's, numbered with the others, as a real Word footnote.
      case 'ref': return [new d.FootnoteReferenceRun(n.n)];
      case 'note': return [];
      // Lot 36: an assembled piece resolves cross-references; one left over shows as written.
      case 'xref': return [new d.TextRun({ text: `{${n.kind}:${n.id}}`, ...f })];
    }
  });
  const line = (md: string, f: Style = {}) => runs(parseInline(md), f);
  let lists = 0;

  // Lot 37: `para` is the style of its paragraphs (the abstract's), Normal otherwise.
  const blocksOf = (blocks: readonly MdBlock[], tail: Child[], lead: Child[], para?: string): Part[] => blocks.flatMap((b, i): Part[] => {
    const end = i === blocks.length - 1 ? tail : [];
    const start = i === 0 ? lead : [];
    switch (b.t) {
      case 'p': return [new d.Paragraph({ ...(para ? { style: para } : {}), children: [...start, ...runs(b.c), ...end] })];
      case 'h': return [new d.Paragraph({ heading: b.level === 2 ? d.HeadingLevel.HEADING_2 : d.HeadingLevel.HEADING_3, children: [...start, ...runs(b.c), ...end] })];
      case 'quote': return [new d.Paragraph({ style: 'Quote', children: [...start, ...runs(b.c), ...end] })];
      case 'list': {
        const instance = ++lists;
        return b.items.map((it, j) => new d.Paragraph({
          // docx gives a bullet the List Paragraph style itself: naming it too would write it twice.
          ...(b.ordered ? { style: 'ListParagraph' } : {}),
          children: [...(j === 0 ? start : []), ...runs(it), ...(j === b.items.length - 1 ? end : [])],
          ...(b.ordered ? { numbering: { reference: 'ordered', level: 0, instance } } : { bullet: { level: 0 } }),
        }));
      }
    }
  });

  const caption = (text: string, keepNext = false) => new d.Paragraph({ style: 'Caption', keepNext, children: line(text) });
  // Lot 34: a figure's width, side, border and where its caption goes, from the layout and its capsule.
  const SIDE = { left: d.AlignmentType.LEFT, center: d.AlignmentType.CENTER, right: d.AlignmentType.RIGHT } as const;
  const edge = { style: d.BorderStyle.SINGLE, size: 4, color: PAPER_INK.slice(1), space: 2 };
  const figure = (f: Figure, own: CapsuleDisplay | undefined): Part[] => {
    const shown = figureDisplay(layout, own);
    // Lot 36: kept with its text, the figure and its caption keep with the paragraph after them.
    const keepNext = shown.keep;
    // Lot 37: the figure's own room, as an empty line of that height above and below it.
    const room = (keepNext: boolean) => new d.Paragraph({ keepNext, spacing: { before: 0, after: 0, line: Math.round(shown.space * TWIPS_PER_PT), lineRule: d.LineRuleType.EXACT }, children: [] });
    const placed = (parts: Part[], text: string) => {
      const c = text ? [caption(text, keepNext || shown.caption === 'above')] : [];
      const all = shown.caption === 'above' ? [...c, ...parts] : [...parts, ...c];
      return shown.space ? [room(true), ...all, room(keepNext)] : all;
    };
    switch (f.kind) {
      case 'picture': {
        const scale = Math.min(1, (PAGE_WIDTH * shown.width) / 100 / f.width);
        const picture = new d.Paragraph({
          alignment: SIDE[shown.align],
          keepNext: keepNext || (Boolean(f.caption) && shown.caption === 'below'),
          ...(shown.border ? { border: { top: edge, bottom: edge, left: edge, right: edge } } : {}),
          children: [new d.ImageRun({ type: f.type, data: f.bytes, transformation: { width: Math.round(f.width * scale), height: Math.round(f.height * scale) }, altText: { name: f.alt, description: f.alt, title: f.alt } })],
        });
        // Lot 36: text wrapped around it: the picture and its caption in a floating table on its side.
        if (shown.wrap) {
          const cells = (shown.caption === 'above' && f.caption ? [caption(f.caption)] : []).concat([picture], shown.caption !== 'above' && f.caption ? [caption(f.caption)] : []);
          const none = { style: d.BorderStyle.NONE, size: 0, color: 'auto' };
          // About 20 points beside the text, as the preview's 2em, and the figure's own room (lot 37).
          const gap = 400 + Math.round(shown.space * TWIPS_PER_PT);
          return [new d.Table({
            width: { size: shown.width, type: d.WidthType.PERCENTAGE },
            borders: { top: none, bottom: none, left: none, right: none, insideHorizontal: none, insideVertical: none },
            float: {
              horizontalAnchor: d.TableAnchorType.MARGIN, relativeHorizontalPosition: shown.align === 'left' ? d.RelativeHorizontalPosition.LEFT : d.RelativeHorizontalPosition.RIGHT,
              verticalAnchor: d.TableAnchorType.TEXT, absoluteVerticalPosition: 0,
              leftFromText: shown.align === 'left' ? 0 : gap, rightFromText: shown.align === 'left' ? gap : 0, bottomFromText: Math.round(gap * 0.6),
              overlap: d.OverlapType.NEVER,
            },
            rows: [new d.TableRow({ children: [new d.TableCell({ borders: { top: none, bottom: none, left: none, right: none }, children: cells })] })],
          })];
        }
        return placed([picture], f.caption);
      }
      case 'link':
        return placed([new d.Paragraph({ alignment: SIDE[shown.align], children: [new d.ExternalHyperlink({ link: f.href, children: [new d.TextRun({ text: `Picture: ${f.alt}`, style: 'Hyperlink' })] })] })], f.caption);
      case 'table': {
        const row = (cells: string[], header = false) => new d.TableRow({
          tableHeader: header,
          children: cells.map((v) => new d.TableCell({ children: [new d.Paragraph({ children: [new d.TextRun({ text: v, bold: header })] })] })),
        });
        return placed([
          ...(f.title ? [new d.Paragraph({ children: [new d.TextRun({ text: f.title, bold: true })] })] : []),
          new d.Table({ width: { size: shown.width, type: d.WidthType.PERCENTAGE }, alignment: SIDE[shown.align], rows: [row(f.columns, true), ...f.rows.map((r) => row(r))] }),
        ], f.caption);
      }
      case 'number':
        return placed([
          ...(f.title ? [new d.Paragraph({ alignment: SIDE[shown.align], children: [new d.TextRun({ text: f.title, bold: true })] })] : []),
          new d.Paragraph({ alignment: SIDE[shown.align], children: [new d.TextRun({ text: f.value, bold: true, size: 40 }), new d.TextRun({ text: ` ${f.label}` })] }),
        ], f.caption);
      case 'missing':
        return [new d.Paragraph({ children: [new d.TextRun({ text: `[${f.alt}: ${f.reason}]`, italics: true })] })];
    }
  };

  // Lot 36: the front matter goes with the title: its subtitle and authors under it.
  const front = piece.front;
  const byline = bylineOf(front.authors);
  const titleParas: Part[] = [
    new d.Paragraph({ heading: d.HeadingLevel.TITLE, children: [new d.TextRun(title)] }),
    ...(front.subtitle ? [new d.Paragraph({ style: 'Subtitle', children: [new d.TextRun(front.subtitle)] })] : []),
    ...(byline.names.length ? [new d.Paragraph({
      style: 'Authors',
      children: byline.names.flatMap((n, i) => [
        ...(i === 0 ? [] : [new d.TextRun(i === byline.names.length - 1 ? ` ${terms.and} ` : ', ')]),
        new d.TextRun(n.name), ...(n.mark ? [new d.TextRun({ text: n.mark, superScript: true })] : []),
      ]),
    })] : []),
    ...byline.affiliations.map((a) => new d.Paragraph({
      style: 'Affiliation',
      children: [...(a.mark ? [new d.TextRun({ text: a.mark, superScript: true }), new d.TextRun(' ')] : []), new d.TextRun(a.text)],
    })),
  ];
  const body: Part[] = [];
  // The abstract opens the text, under a heading the contents do not list.
  if (front.abstract.length) {
    body.push(new d.Paragraph({ style: 'ContentsTitle', children: [new d.TextRun(terms.abstract)] }), ...blocksOf(front.abstract, [], [], 'Abstract'));
  }
  let opened = 0;
  for (const s of piece.sections) {
    if (!s.blocks.length) continue;
    // Lot 34: each section from a new page, when the layout says so (the first follows the
    // title); lot 36: or when the section says so itself.
    const first = opened++ === 0;
    // A section of its own that opens the text after a title page or the contents is on a new page already.
    const opensPage = first && !body.length && (layout.page.titlePage || layout.page.contents.show);
    // A hidden heading runs on from the section before: only its own new page breaks it.
    const newPage = (layout.page.sectionBreak && !first && !s.hidden) || (s.newPage && !opensPage);
    // Lot 36: a hidden heading leaves the section without one (a page break of its own when it starts a page).
    if (s.hidden) { if (newPage) body.push(new d.Paragraph({ children: [new d.PageBreak()] })); }
    else body.push(new d.Paragraph({ heading: d.HeadingLevel.HEADING_1, pageBreakBefore: newPage, children: [new d.TextRun(sectionHeading(piece, s))] }));
    for (const b of s.blocks) {
      // Lot 34: a page break before a block, set on its capsule.
      if (b.capsule.display?.breakBefore) body.push(new d.Paragraph({ children: [new d.PageBreak()] }));
      const f = figures.get(b.capsule.id);
      if (f) body.push(...figure(f, b.capsule.display));
      if (!b.blocks.length) continue;
      const tail: Child[] = !b.cite ? [] : 'note' in b.cite ? [new d.FootnoteReferenceRun(b.cite.note)] : [new d.TextRun(' '), ...line(b.cite.mark)];
      const lead: Child[] = piece.mode.script && b.readOut ? [new d.TextRun({ text: `${terms.readOut.toUpperCase()}: `, bold: true })] : [];
      body.push(...blocksOf(b.blocks, tail, lead));
    }
  }
  if (piece.references.length) {
    body.push(new d.Paragraph({ heading: d.HeadingLevel.HEADING_1, children: [new d.TextRun(terms.references)] }));
    for (const r of piece.references) body.push(new d.Paragraph({ style: 'References', children: line(r) }));
  }
  if (piece.annex.length) {
    const a = annexOf(piece);
    body.push(new d.Paragraph({ heading: d.HeadingLevel.HEADING_1, children: [new d.TextRun(a.title)] }));
    for (const e of a.entries) body.push(new d.Paragraph({ style: 'References', children: [...line(e.entry), new d.TextRun(` ${e.where}`)] }));
  }

  // ---- The page: size, margins, the title page, the contents, headers, footers and numbers ----
  const pg = layout.page;
  const size = PAGE_SIZES.find((x) => x.id === pg.size) ?? PAGE_SIZES[0];
  const margin = (mm: number) => Math.round(mm * TWIPS_PER_MM);
  const pageProps = {
    size: { width: Math.round(size.width * TWIPS_PER_MM), height: Math.round(size.height * TWIPS_PER_MM) },
    margin: { top: margin(pg.margins.top), right: margin(pg.margins.right), bottom: margin(pg.margins.bottom), left: margin(pg.margins.left), header: margin(Math.min(12, pg.margins.top / 2)), footer: margin(Math.min(12, pg.margins.bottom / 2)) },
  };
  const placeAlign = (place: string) => (place.endsWith('left') ? d.AlignmentType.LEFT : place.endsWith('right') ? d.AlignmentType.RIGHT : d.AlignmentType.CENTER);
  const numbered = pg.numbers.show;
  const numberPara = (style: 'Header' | 'Footer') => new d.Paragraph({ style, alignment: placeAlign(pg.numbers.place), children: [new d.TextRun({ children: [d.PageNumber.CURRENT] })] });
  const textPara = (style: 'Header' | 'Footer', text: string) => new d.Paragraph({ style, children: [new d.TextRun(pageLine(text, title))] });
  const headers = (withNumber: boolean) => {
    const top = withNumber && numbered && pg.numbers.place.startsWith('top');
    const bottom = withNumber && numbered && pg.numbers.place.startsWith('bottom');
    const head = [...(pg.header ? [textPara('Header', pg.header)] : []), ...(top ? [numberPara('Header')] : [])];
    const foot = [...(pg.footer ? [textPara('Footer', pg.footer)] : []), ...(bottom ? [numberPara('Footer')] : [])];
    return {
      ...(head.length ? { headers: { default: new d.Header({ children: head }) } } : {}),
      ...(foot.length ? { footers: { default: new d.Footer({ children: foot }) } } : {}),
    };
  };
  const formatType = pg.numbers.style === 'roman' ? d.NumberFormat.LOWER_ROMAN : d.NumberFormat.DECIMAL;
  // Word lays its pages out itself, so pages are counted by section: the title page, the
  // contents, then the text, each taken to start on a page of its own (lot 28's preview counts
  // real pages). A page shows its number from `from` on, starting at `start`.
  const sections: { properties: object; headers?: object; footers?: object; children: Part[] }[] = [];
  let pageNo = 1;
  const numberFor = (first: number) => pg.numbers.start + (first - pg.numbers.from);
  if (pg.titlePage) {
    sections.push({ properties: { page: pageProps }, children: titleParas });
    pageNo += 1;
  }
  if (pg.contents.show) {
    const shows = numbered && pageNo >= pg.numbers.from;
    sections.push({
      properties: { page: { ...pageProps, ...(shows ? { pageNumbers: { start: numberFor(pageNo), formatType } } : {}) } },
      ...headers(shows),
      children: [
        ...(pg.titlePage ? [] : titleParas),
        new d.Paragraph({ style: 'ContentsTitle', children: [new d.TextRun(pg.contents.title || terms.contents)] }),
        new d.TableOfContents(pg.contents.title || terms.contents, { hyperlink: true, headingStyleRange: `1-${pg.contents.depth}` }),
      ],
    });
    pageNo += 1;
  }
  const textFirst = pageNo;
  // The text's first page shows a number when `from` is reached by then; later, Word's
  // "different first page" leaves that one page bare, and numbers follow from the next. Word
  // cannot leave more pages bare, not knowing where its pages break (the preview can).
  const shows = numbered;
  const bareFirst = numbered && pg.numbers.from > textFirst;
  const startAt = Math.max(0, numberFor(textFirst));
  const textHeaders = headers(shows);
  sections.push({
    properties: { page: { ...pageProps, ...(shows ? { pageNumbers: { start: startAt, formatType } } : {}) }, ...(bareFirst ? { titlePage: true } : {}) },
    ...textHeaders,
    children: [...(pg.titlePage || pg.contents.show ? [] : titleParas), ...body],
  });

  const fonts = (await Promise.all(layoutFonts(layout).map(embeddedFont))).filter((f): f is NonNullable<typeof f> => f != null);
  const doc = new d.Document({
    title,
    styles: {
      default: { document: { run: run('body'), paragraph: paragraph('body') } },
      paragraphStyles,
    },
    features: { updateFields: pg.contents.show },
    fonts: fonts as unknown as ConstructorParameters<Docx['Document']>[0]['fonts'],
    footnotes: Object.fromEntries(piece.notes.map((note, i) => [i + 1, { children: [new d.Paragraph({ style: 'FootnoteText', children: line(note) })] }])),
    numbering: {
      config: [{ reference: 'ordered', levels: [{ level: 0, format: d.LevelFormat.DECIMAL, text: '%1.', alignment: d.AlignmentType.START, style: { paragraph: { indent: { left: Math.max(360, Math.round(layout.styles.list.indent * TWIPS_PER_PT)), hanging: 360 } } } }] }],
    },
    sections: sections as unknown as ConstructorParameters<Docx['Document']>[0]['sections'],
  });
  return d.Packer.toBlob(doc);
}

// ---- Entry points -------------------------------------------------------------------------

/** Downloads the piece as Word or Markdown. (A PDF is printed from the print view.) */
export async function downloadPiece(format: 'docx' | 'md', ctx: ExportContext): Promise<void> {
  const piece = exportedPiece(ctx);
  const figures = await loadFigures(piece, ctx);
  const name = fileSlug(ctx.title);
  if (format === 'docx') {
    download(await toDocx(piece, ctx.title, figures), `${name}.docx`);
    return;
  }
  const { text, files } = toMarkdown(piece, ctx.title, figures);
  if (!Object.keys(files).length) {
    download(text, `${name}.md`, 'text/markdown');
    return;
  }
  const { zipSync, strToU8 } = await import('fflate');
  const zip = zipSync({ [`${name}.md`]: strToU8(text), ...files }, { level: 6 });
  download(new Blob([zip], { type: 'application/zip' }), `${name}.zip`);
}
