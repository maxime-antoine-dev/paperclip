// The text of a source's document (lot 33): PDF page by page (unpdf, MIT, pdf.js inside),
// Word and OpenDocument text, EPUB chapter by chapter, plain text and Markdown in parts.
// Pure: bytes in, pages out. Other documents (pictures, tables, audio, old Word, RTF,
// spreadsheets) are not read, and say why.

import { strFromU8, unzipSync } from 'fflate';

export type TextUnit = 'page' | 'part' | 'chapter';
export type ReadText =
  | { status: 'ok'; unit: TextUnit; pages: string[] }
  | { status: 'empty' | 'unsupported' | 'failed'; reason: string };

/** The most text kept from one document, in characters; the rest is left out, and said. */
export const TEXT_LIMITS = { chars: 2_000_000, pages: 5000, part: 4000, unzipped: 64 * 1024 * 1024, seconds: 60 } as const;

const ZIP_MIMES = {
  docx: 'application/vnd.openxmlformats-officedocument.wordprocessingml.document',
  odt: 'application/vnd.oasis.opendocument.text',
  epub: 'application/epub+zip',
};

const ENTITIES: Record<string, string> = { amp: '&', lt: '<', gt: '>', quot: '"', apos: "'", nbsp: '\u00a0' };
const decode = (s: string) => s.replace(/&(#x[0-9a-f]+|#\d+|[a-z]+);/gi, (all, e: string) => {
  if (e[0] === '#') {
    const n = e[1] === 'x' || e[1] === 'X' ? parseInt(e.slice(2), 16) : parseInt(e.slice(1), 10);
    return Number.isFinite(n) && n > 0 && n < 0x110000 ? String.fromCodePoint(n) : all;
  }
  return ENTITIES[e.toLowerCase()] ?? all;
});
/** Lines trimmed, runs of spaces and of blank lines made one. */
const tidy = (s: string) => s.replace(/\r\n?/g, '\n').replace(/[ \t\f\v\u00a0]+/g, ' ').replace(/ *\n */g, '\n').replace(/\n{3,}/g, '\n\n').trim();

/** Text cut into parts of about `size` characters, at paragraph breaks where it can. */
export function parts(text: string, size: number = TEXT_LIMITS.part): string[] {
  const out: string[] = [];
  let cur = '';
  for (const para of text.split(/\n{2,}/)) {
    if (cur && cur.length + para.length + 2 > size) { out.push(cur); cur = ''; }
    if (para.length > size) {
      for (let i = 0; i < para.length; i += size) out.push(para.slice(i, i + size));
      continue;
    }
    cur = cur ? `${cur}\n\n${para}` : para;
  }
  if (cur) out.push(cur);
  return out;
}

/** Within the limits: at most so many pages and characters. */
function bounded(unit: TextUnit, raw: string[]): ReadText {
  const pages: string[] = [];
  let chars = 0;
  for (const p of raw.slice(0, TEXT_LIMITS.pages)) {
    const left = TEXT_LIMITS.chars - chars;
    if (left <= 0) break;
    const page = p.slice(0, left);
    pages.push(page);
    chars += page.length;
  }
  if (!pages.some((p) => p.trim())) return { status: 'empty', reason: unit === 'page' ? 'No text could be read: it looks like a scan, pictures of pages.' : 'The document holds no text.' };
  return { status: 'ok', unit, pages };
}

/** The files of a zip, refusing one that would unpack past the limit (a zip bomb). */
function unzip(data: Uint8Array, wanted: (name: string) => boolean): Record<string, Uint8Array> {
  let total = 0;
  return unzipSync(data, {
    filter: (f) => {
      if (!wanted(f.name)) return false;
      total += f.originalSize;
      if (total > TEXT_LIMITS.unzipped) throw new Error('The document unpacks to too much.');
      return true;
    },
  });
}

/** Word's text: its runs of text in order, with paragraphs, tabs and line breaks; nothing else. */
export function docxText(data: Uint8Array): string {
  const files = unzip(data, (n) => n === 'word/document.xml');
  const xml = files['word/document.xml'];
  if (!xml) throw new Error('This is not a Word document.');
  let out = '';
  for (const m of strFromU8(xml).matchAll(/<w:t(?:\s[^>]*)?>([^<]*)<\/w:t>|<w:tab\/>|<w:(?:br|cr)\/>|<\/w:p>/g)) {
    if (m[1] !== undefined) out += decode(m[1]);
    else if (m[0] === '<w:tab/>') out += '\t';
    else if (m[0] === '</w:p>') out += '\n\n';
    else out += '\n';
  }
  return tidy(out);
}

/** OpenDocument text: its paragraphs and headings. */
export function odtText(data: Uint8Array): string {
  const files = unzip(data, (n) => n === 'content.xml');
  const xml = files['content.xml'];
  if (!xml) throw new Error('This is not an OpenDocument text.');
  const body = strFromU8(xml).replace(/^[\s\S]*?<office:body>/, '');
  return tidy(decode(body.replace(/<text:tab\/>/g, '\t').replace(/<text:line-break\/>/g, '\n').replace(/<text:s(?: text:c="(\d+)")?\/>/g, (_, n?: string) => ' '.repeat(Number(n ?? 1)))
    .replace(/<\/text:(p|h)>/g, '\n\n').replace(/<[^>]+>/g, '')));
}

/** An HTML or XHTML page as text: blocks on their own lines, scripts and styles left out. */
export function htmlText(html: string): string {
  return tidy(decode(html.replace(/<(script|style|head)[\s\S]*?<\/\1>/gi, '')
    .replace(/<br\s*\/?>/gi, '\n').replace(/<\/(p|div|h[1-6]|li|blockquote|tr|section|article)>/gi, '\n\n').replace(/<[^>]+>/g, '')));
}

/** An EPUB's chapters, in reading order (its spine). */
export function epubChapters(data: Uint8Array): string[] {
  const files = unzip(data, (n) => !/\.(png|jpe?g|gif|webp|svg|ttf|otf|woff2?|mp3|mp4)$/i.test(n));
  const text = (name: string) => (files[name] ? strFromU8(files[name]) : '');
  const container = text('META-INF/container.xml');
  const opfPath = /full-path="([^"]+)"/.exec(container)?.[1];
  if (!opfPath) throw new Error('This is not an EPUB book.');
  const opf = text(opfPath);
  const base = opfPath.includes('/') ? opfPath.slice(0, opfPath.lastIndexOf('/') + 1) : '';
  const items = new Map<string, string>();
  for (const m of opf.matchAll(/<item\b[^>]*>/g)) {
    const id = /\bid="([^"]+)"/.exec(m[0])?.[1];
    const href = /\bhref="([^"]+)"/.exec(m[0])?.[1];
    if (id && href) items.set(id, decodeURIComponent(href));
  }
  const chapters: string[] = [];
  for (const m of opf.matchAll(/<itemref\b[^>]*\bidref="([^"]+)"/g)) {
    const href = items.get(m[1]);
    if (!href) continue;
    const page = htmlText(text(base + href));
    if (page) chapters.push(page);
  }
  return chapters;
}

/** A PDF's pages, read by pdf.js through unpdf (loaded the first time one is read). */
async function pdfPages(data: Uint8Array): Promise<string[]> {
  const { extractText, getDocumentProxy } = await import('unpdf');
  const pdf = await getDocumentProxy(new Uint8Array(data));
  try {
    const { text } = await extractText(pdf, { mergePages: false });
    return text.map(tidy);
  } finally {
    // Frees pdf.js's memory for this document (not in unpdf's types).
    await (pdf as unknown as { destroy?: () => Promise<void> }).destroy?.();
  }
}

const within = <T>(work: Promise<T>, what: string): Promise<T> => new Promise<T>((resolve, reject) => {
  const timer = setTimeout(() => reject(new Error(`Reading the ${what} took more than ${TEXT_LIMITS.seconds} seconds.`)), TEXT_LIMITS.seconds * 1000);
  work.then((v) => { clearTimeout(timer); resolve(v); }, (e: unknown) => { clearTimeout(timer); reject(e instanceof Error ? e : new Error(String(e))); });
});

/** How a document's mime type is read, or why it is not. */
export function readsAs(mime: string): { as: 'pdf' | 'docx' | 'odt' | 'epub' | 'text' } | { not: string } {
  if (mime === 'application/pdf') return { as: 'pdf' };
  if (mime === ZIP_MIMES.docx) return { as: 'docx' };
  if (mime === ZIP_MIMES.odt) return { as: 'odt' };
  if (mime === ZIP_MIMES.epub) return { as: 'epub' };
  if (mime === 'text/plain' || mime === 'text/markdown') return { as: 'text' };
  if (mime.startsWith('image/')) return { not: 'A picture holds no text to read.' };
  if (mime.startsWith('audio/')) return { not: 'A recording holds no text to read.' };
  if (mime === 'text/csv' || mime === 'text/tab-separated-values' || mime === 'application/json') return { not: 'A table: read_dataset reads it.' };
  return { not: 'paperclip does not read this kind of document yet (old Word, RTF, spreadsheets).' };
}

/** The text of a document, by its type. Never throws: a document that fails says why. */
export async function readText(data: Uint8Array, mime: string): Promise<ReadText> {
  const how = readsAs(mime);
  if ('not' in how) return { status: 'unsupported', reason: how.not };
  try {
    switch (how.as) {
      case 'pdf': return bounded('page', await within(pdfPages(data), 'PDF'));
      case 'docx': return bounded('part', parts(docxText(data)));
      case 'odt': return bounded('part', parts(odtText(data)));
      case 'epub': return bounded('chapter', epubChapters(data));
      case 'text': return bounded('part', parts(tidy(new TextDecoder('utf-8').decode(data))));
    }
  } catch (e) {
    return { status: 'failed', reason: `It could not be read: ${e instanceof Error ? e.message : String(e)}` };
  }
}
