// Exports of the piece (lot 4), built in the browser from the same assembled piece the
// editor shows: Word (.docx, with real footnotes), Markdown (a .zip when it has figures)
// and the figures a print view needs for a PDF. Charts are drawn here, in the light theme,
// from their data; uploaded pictures are fetched from the project. Nothing is sent anywhere.

import { drawChart } from '@paperclip/core/chart-option';
import { tableToCsv } from '@paperclip/core/data';
import { escapeMarkdown, parseInline, type Inline, type MdBlock } from '@paperclip/core/markdown';
import type { Board } from '@paperclip/core/model';
import { assemblePiece, type CiteSource, type Piece, type PieceBlock, type PieceSection } from '@paperclip/core/writing';
import { sourceCaption, sourceLabel } from '../charts/ChartView.tsx';
import { isDataSource, loadDocumentBytes, prepare, type Via } from '../charts/dataset.ts';
import { download, pngOf, svgOf } from '../charts/echarts.ts';
import { lightChartTheme } from '../charts/theme.ts';
import { imageUrl } from '../lib/sync.ts';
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

/** Every figure of the piece, by capsule id. One that fails says why, in the document. */
export async function loadFigures(piece: Piece, ctx: ExportContext): Promise<Map<string, Figure>> {
  const todo = piece.sections.flatMap((s) => s.blocks).filter((b) => b.figure);
  const out = new Map<string, Figure>();
  let next = 0;
  const worker = async () => {
    while (next < todo.length) {
      const b = todo[next++];
      try {
        out.set(b.capsule.id, b.figure!.kind === 'chart' ? await chartFigure(b, ctx) : await imageFigure(b, ctx));
      } catch (e) {
        out.set(b.capsule.id, { kind: 'missing', alt: b.capsule.title, reason: e instanceof Error ? e.message : 'It could not be drawn.' });
      }
    }
  };
  await Promise.all(Array.from({ length: Math.min(AT_ONCE, todo.length) }, worker));
  return out;
}

/** "1. Context (2.5 min)": a section's heading, with its timing in a script. */
export function sectionHeading(piece: Piece, s: PieceSection): string {
  const head = s.number ? `${s.number}. ${s.topic.title}` : s.topic.title;
  return piece.mode.script && s.words ? `${head} (${s.minutes} min)` : head;
}

const annexTitle = (piece: Piece) => (piece.mode.script ? 'Show notes' : 'Annex: the sources');
/** The annex or show notes, each entry numbered when the text cites by number. */
export const annexOf = (piece: Piece) => ({
  title: annexTitle(piece),
  entries: piece.annex.map((a) => ({
    ...a, entry: piece.writing.citations === 'numbered' ? `[${a.n}] ${a.entry}` : a.entry, where: `Cited in ${a.sections.join('; ')}.`,
  })),
});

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

/** The piece as Markdown, with its figures' files (figures/…) for the zip. */
export function toMarkdown(piece: Piece, title: string, figures: ReadonlyMap<string, Figure>): { text: string; files: Record<string, Uint8Array> } {
  const out: string[] = [`# ${mdHeading(title)}`];
  const files: Record<string, Uint8Array> = {};
  let n = 0;
  for (const s of piece.sections) {
    if (!s.blocks.length) continue;
    out.push(`## ${mdHeading(sectionHeading(piece, s))}`);
    for (const b of s.blocks) {
      const f = figures.get(b.capsule.id);
      if (f) {
        if (f.kind === 'picture') {
          const name = `figures/figure-${++n}`;
          files[`${name}.${f.ext}`] = f.bytes;
          if (f.csv != null) files[`${name}.csv`] = new TextEncoder().encode(f.csv);
          out.push(`![${escapeMarkdown(f.alt)}](${name}.${f.ext})${f.caption ? `\n${f.caption}` : ''}${f.csv != null ? `\n[The data](${name}.csv)` : ''}`);
        } else if (f.kind === 'link') out.push(`![${escapeMarkdown(f.alt)}](${f.href})${f.caption ? `\n${f.caption}` : ''}`);
        else if (f.kind === 'table') out.push([f.title ? `**${mdHeading(f.title)}**` : '', markdownTable(f), f.caption].filter(Boolean).join('\n\n'));
        else if (f.kind === 'number') out.push([f.title ? `**${mdHeading(f.title)}**` : '', `**${f.value}** ${escapeMarkdown(f.label)}`, f.caption].filter(Boolean).join('\n\n'));
        else out.push(`*[${escapeMarkdown(f.alt)}: ${escapeMarkdown(f.reason)}]*`);
      }
      const text = b.capsule.text?.trim();
      if (!text || !b.blocks.length) continue;
      const cite = !b.cite ? '' : 'note' in b.cite ? `[^${b.cite.note}]` : ` ${b.cite.mark}`;
      // The marker is a paragraph of its own, so a quote written as "> …" stays a quote.
      if (piece.mode.script && b.readOut) out.push('**[Read out]**');
      out.push(`${text}${cite}`);
    }
  }
  if (piece.references.length) out.push('## References', piece.references.map((r) => `- ${r}`).join('\n'));
  if (piece.annex.length) {
    const a = annexOf(piece);
    out.push(`## ${a.title}`, a.entries.map((e) => `- ${e.entry} ${escapeMarkdown(e.where)}`).join('\n'));
  }
  if (piece.notes.length) out.push(piece.notes.map((note, i) => `[^${i + 1}]: ${note}`).join('\n'));
  return { text: `${out.join('\n\n')}\n`, files };
}

// ---- Word ---------------------------------------------------------------------------------

type Docx = typeof import('docx');
type Style = { bold?: boolean; italics?: boolean; style?: string };

async function toDocx(piece: Piece, title: string, figures: ReadonlyMap<string, Figure>): Promise<Blob> {
  const d: Docx = await import('docx');
  type Child = InstanceType<Docx['TextRun']> | InstanceType<Docx['ExternalHyperlink']> | InstanceType<Docx['FootnoteReferenceRun']> | InstanceType<Docx['ImageRun']>;
  type Part = InstanceType<Docx['Paragraph']> | InstanceType<Docx['Table']>;

  const runs = (nodes: readonly Inline[], f: Style = {}): Child[] => nodes.flatMap((n): Child[] => {
    switch (n.t) {
      case 'text': return [new d.TextRun({ text: n.v, ...f })];
      case 'br': return [new d.TextRun({ text: '', break: 1 })];
      case 'em': return runs(n.c, { ...f, italics: true });
      case 'strong': return runs(n.c, { ...f, bold: true });
      case 'link': return [new d.ExternalHyperlink({ link: n.href, children: runs(n.c, { ...f, style: 'Hyperlink' }) as InstanceType<Docx['TextRun']>[] })];
    }
  });
  const line = (md: string, f: Style = {}) => runs(parseInline(md), f);
  let lists = 0;

  const blocksOf = (blocks: readonly MdBlock[], tail: Child[], lead: Child[]): Part[] => blocks.flatMap((b, i): Part[] => {
    const end = i === blocks.length - 1 ? tail : [];
    const start = i === 0 ? lead : [];
    switch (b.t) {
      case 'p': return [new d.Paragraph({ children: [...start, ...runs(b.c), ...end] })];
      case 'h': return [new d.Paragraph({ heading: d.HeadingLevel.HEADING_3, children: [...start, ...runs(b.c), ...end] })];
      case 'quote': return [new d.Paragraph({ indent: { left: 720, right: 720 }, children: [...start, ...runs(b.c, { italics: true }), ...end] })];
      case 'list': {
        const instance = ++lists;
        return b.items.map((it, j) => new d.Paragraph({
          children: [...(j === 0 ? start : []), ...runs(it), ...(j === b.items.length - 1 ? end : [])],
          ...(b.ordered ? { numbering: { reference: 'ordered', level: 0, instance } } : { bullet: { level: 0 } }),
        }));
      }
    }
  });

  const caption = (text: string) => new d.Paragraph({ alignment: d.AlignmentType.CENTER, children: line(text, { italics: true }) });
  const figure = (f: Figure): Part[] => {
    switch (f.kind) {
      case 'picture': {
        const scale = Math.min(1, PAGE_WIDTH / f.width);
        return [
          new d.Paragraph({
            alignment: d.AlignmentType.CENTER,
            children: [new d.ImageRun({ type: f.type, data: f.bytes, transformation: { width: Math.round(f.width * scale), height: Math.round(f.height * scale) }, altText: { name: f.alt, description: f.alt, title: f.alt } })],
          }),
          ...(f.caption ? [caption(f.caption)] : []),
        ];
      }
      case 'link':
        return [new d.Paragraph({ children: [new d.ExternalHyperlink({ link: f.href, children: [new d.TextRun({ text: `Picture: ${f.alt}`, style: 'Hyperlink' })] })] }), ...(f.caption ? [caption(f.caption)] : [])];
      case 'table': {
        const row = (cells: string[], header = false) => new d.TableRow({
          tableHeader: header,
          children: cells.map((v) => new d.TableCell({ children: [new d.Paragraph({ children: [new d.TextRun({ text: v, bold: header })] })] })),
        });
        return [
          ...(f.title ? [new d.Paragraph({ children: [new d.TextRun({ text: f.title, bold: true })] })] : []),
          new d.Table({ width: { size: 100, type: d.WidthType.PERCENTAGE }, rows: [row(f.columns, true), ...f.rows.map((r) => row(r))] }),
          ...(f.caption ? [caption(f.caption)] : []),
        ];
      }
      case 'number':
        return [
          ...(f.title ? [new d.Paragraph({ children: [new d.TextRun({ text: f.title, bold: true })] })] : []),
          new d.Paragraph({ children: [new d.TextRun({ text: f.value, bold: true, size: 40 }), new d.TextRun({ text: ` ${f.label}` })] }),
          ...(f.caption ? [caption(f.caption)] : []),
        ];
      case 'missing':
        return [new d.Paragraph({ children: [new d.TextRun({ text: `[${f.alt}: ${f.reason}]`, italics: true })] })];
    }
  };

  const body: Part[] = [new d.Paragraph({ heading: d.HeadingLevel.TITLE, children: [new d.TextRun(title)] })];
  for (const s of piece.sections) {
    if (!s.blocks.length) continue;
    body.push(new d.Paragraph({ heading: d.HeadingLevel.HEADING_1, children: [new d.TextRun(sectionHeading(piece, s))] }));
    for (const b of s.blocks) {
      const f = figures.get(b.capsule.id);
      if (f) body.push(...figure(f));
      if (!b.blocks.length) continue;
      const tail: Child[] = !b.cite ? [] : 'note' in b.cite ? [new d.FootnoteReferenceRun(b.cite.note)] : [new d.TextRun(' '), ...line(b.cite.mark)];
      const lead: Child[] = piece.mode.script && b.readOut ? [new d.TextRun({ text: 'READ OUT: ', bold: true })] : [];
      body.push(...blocksOf(b.blocks, tail, lead));
    }
  }
  if (piece.references.length) {
    body.push(new d.Paragraph({ heading: d.HeadingLevel.HEADING_1, children: [new d.TextRun('References')] }));
    for (const r of piece.references) body.push(new d.Paragraph({ indent: { left: 360, hanging: 360 }, children: line(r) }));
  }
  if (piece.annex.length) {
    const a = annexOf(piece);
    body.push(new d.Paragraph({ heading: d.HeadingLevel.HEADING_1, children: [new d.TextRun(a.title)] }));
    for (const e of a.entries) body.push(new d.Paragraph({ indent: { left: 360, hanging: 360 }, children: [...line(e.entry), new d.TextRun(` ${e.where}`)] }));
  }

  const doc = new d.Document({
    title,
    footnotes: Object.fromEntries(piece.notes.map((note, i) => [i + 1, { children: [new d.Paragraph({ children: line(note) })] }])),
    numbering: {
      config: [{ reference: 'ordered', levels: [{ level: 0, format: d.LevelFormat.DECIMAL, text: '%1.', alignment: d.AlignmentType.START, style: { paragraph: { indent: { left: 720, hanging: 360 } } } }] }],
    },
    sections: [{ children: body }],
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
