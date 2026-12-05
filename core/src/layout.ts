// A document's styles (lot 26): how each type of text looks (its font, size, weight, slant,
// underline, colour, capitals, alignment and spacing) and how the page is set (its size,
// margins, page numbers, header and footer, a title page and a table of contents). One
// sheet per project, kept in the board's writing settings and changed by `updateWriting`,
// so it is in the history, undone, live for everyone and replayed the same everywhere.
// Write mode, the print view and preview, Word and published pages all read it from here.
//
// A board stores only what differs from its preset's sheet (`Writing.layout`), so a preset
// can bring better defaults later and a change of preset keeps what was set by hand.

import { cssFamily, isFontId, type FontId } from './fonts.ts';

export const TEXT_KINDS = [
  { id: 'title', label: 'Title', help: 'The title of the piece.' },
  // Lot 37: the front matter under the title.
  { id: 'subtitle', label: 'Subtitle', help: 'The line under the title.' },
  { id: 'authors', label: 'Authors', help: 'The authors’ names under the title.' },
  { id: 'affiliation', label: 'Affiliations', help: 'Where the authors work or study, under their names.' },
  { id: 'abstract', label: 'Abstract', help: 'The abstract’s text (its heading is a Heading 1).' },
  { id: 'h1', label: 'Heading 1', help: 'The heading of each section.' },
  { id: 'h2', label: 'Heading 2', help: 'A heading in a capsule’s text, written ## Heading.' },
  { id: 'h3', label: 'Heading 3', help: 'A smaller heading, written ### Heading.' },
  { id: 'body', label: 'Body', help: 'The running text.' },
  { id: 'quote', label: 'Quote', help: 'A quote set apart, written > quote.' },
  { id: 'list', label: 'List', help: 'Bulleted and numbered lists.' },
  { id: 'caption', label: 'Caption', help: 'Under a picture or a chart, with its source.' },
  { id: 'note', label: 'Note', help: 'The notes at the foot of the page.' },
  { id: 'references', label: 'References', help: 'The list of references and the annex.' },
  { id: 'header', label: 'Header', help: 'The line at the top of each page.' },
  { id: 'footer', label: 'Footer', help: 'The line at the bottom of each page.' },
] as const;

export type TextKind = (typeof TEXT_KINDS)[number]['id'];
const KIND_IDS: ReadonlySet<string> = new Set(TEXT_KINDS.map((k) => k.id));

export const CAPS = [{ id: 'none', label: 'As written' }, { id: 'all', label: 'Capitals' }, { id: 'small', label: 'Small capitals' }] as const;
export type Caps = (typeof CAPS)[number]['id'];
export const ALIGNS = [{ id: 'left', label: 'Left' }, { id: 'center', label: 'Centred' }, { id: 'right', label: 'Right' }, { id: 'justify', label: 'Justified' }] as const;
export type Align = (typeof ALIGNS)[number]['id'];

export type TextStyle = {
  font: FontId;
  /** In points. */
  size: number;
  bold: boolean;
  italic: boolean;
  underline: boolean;
  /** "#rrggbb", or "" for the ink of wherever it is shown (dark on paper, light on a dark screen). */
  color: string;
  caps: Caps;
  align: Align;
  /** A multiple of the size: 1.5 is one and a half lines. */
  lineHeight: number;
  /** In points. */
  spaceBefore: number;
  spaceAfter: number;
  /** From the left margin, in points (a list's or the references' hanging indent). */
  indent: number;
  /** The first line of each paragraph further in, in points (lot 34). */
  firstLine: number;
};

export const PAGE_SIZES = [
  { id: 'a4', label: 'A4', width: 210, height: 297 },
  { id: 'letter', label: 'US Letter', width: 215.9, height: 279.4 },
] as const;
export type PageSize = (typeof PAGE_SIZES)[number]['id'];

export const NUMBER_PLACES = [
  { id: 'bottom-center', label: 'Bottom, centred' }, { id: 'bottom-right', label: 'Bottom right' }, { id: 'bottom-left', label: 'Bottom left' },
  { id: 'top-center', label: 'Top, centred' }, { id: 'top-right', label: 'Top right' }, { id: 'top-left', label: 'Top left' },
] as const;
export type NumberPlace = (typeof NUMBER_PLACES)[number]['id'];
export const NUMBER_STYLES = [{ id: 'arabic', label: '1, 2, 3' }, { id: 'roman', label: 'i, ii, iii' }] as const;
export type NumberStyle = (typeof NUMBER_STYLES)[number]['id'];

export type PageLayout = {
  size: PageSize;
  /** In millimetres. */
  margins: { top: number; right: number; bottom: number; left: number };
  /** The title alone on the first page. */
  titlePage: boolean;
  numbers: {
    show: boolean;
    /** The first page that shows a number (counting the title page and the contents). */
    from: number;
    /** The number that page shows. */
    start: number;
    place: NumberPlace;
    style: NumberStyle;
  };
  /** One line at the top and the bottom of each page but the title page; {title} is the piece's title. */
  header: string;
  footer: string;
  contents: { show: boolean; depth: 1 | 2 | 3; /** "" for "Contents" in the piece's language. */ title: string };
  /** Each section starts a new page (lot 34). */
  sectionBreak: boolean;
};

export const FIGURE_ALIGNS = [{ id: 'left', label: 'Left' }, { id: 'center', label: 'Centred' }, { id: 'right', label: 'Right' }] as const;
export type FigureAlign = (typeof FIGURE_ALIGNS)[number]['id'];
export const CAPTION_PLACES = [{ id: 'below', label: 'Below the figure' }, { id: 'above', label: 'Above the figure' }] as const;
export type CaptionPlace = (typeof CAPTION_PLACES)[number]['id'];

/** How pictures and charts sit in the piece (lot 34). */
export type FigureLayout = {
  /** A share of the text's width, in percent. */
  width: number;
  align: FigureAlign;
  caption: CaptionPlace;
  /** "Figure 1." before each caption, in the order of the piece. */
  numbered: boolean;
  /** The word before the number: "" for "Figure" in the piece's language. */
  label: string;
  /** A thin line around pictures. */
  border: boolean;
};

export type Layout = { styles: Record<TextKind, TextStyle>; page: PageLayout; figures: FigureLayout };

/**
 * One figure's own display, on its capsule (lot 34): its width and alignment, over the
 * layout's, and a page break before its block (for any block, figure or not). `keep`
 * (lot 36) keeps the figure on the same page as its block's text, and `wrap` (lot 36) lets
 * the text run beside a figure set to the left or the right; both absent before lot 36.
 */
export type CapsuleDisplay = {
  width?: number; align?: FigureAlign; breakBefore?: boolean; keep?: boolean; wrap?: boolean;
  /** Room added around the figure, in points (lot 37): above and below it, and beside it when the text wraps. */
  space?: number;
};

/** The ink of text with no colour of its own, on paper: in print, PDF and Word. */
export const PAPER_INK = '#1a1a1a';

type DeepPartial<T> = { [K in keyof T]?: T[K] extends object ? DeepPartial<T[K]> | null : T[K] | null };
/**
 * A change to a layout, or what a board stores: only what differs from the preset. In a
 * change, `null` puts a setting back to the preset's (a whole text type, or one property).
 */
export type LayoutPatch = DeepPartial<Layout>;

export const LAYOUT_LIMITS = {
  size: [6, 96], lineHeight: [0.8, 3], space: [0, 96], indent: [0, 144], margin: [5, 80],
  from: [1, 999], start: [0, 9999], line: 200, contentsTitle: 100,
  firstLine: [0, 72], figureWidth: [20, 100], figureLabel: 30, figureSpace: [0, 72],
} as const;

// ---- The presets' sheets ---------------------------------------------------------------------

const style = (over: Partial<TextStyle> = {}): TextStyle => ({
  font: 'newsreader', size: 11, bold: false, italic: false, underline: false, color: '', caps: 'none', align: 'left',
  lineHeight: 1.5, spaceBefore: 0, spaceAfter: 6, indent: 0, firstLine: 0, ...over,
});

const BASE: Layout = {
  styles: {
    title: style({ size: 26, lineHeight: 1.15, spaceAfter: 18 }),
    // Lot 37: boards from before have none stored, and take these.
    subtitle: style({ size: 15, italic: true, lineHeight: 1.3, spaceBefore: 0, spaceAfter: 12 }),
    authors: style({ size: 12, lineHeight: 1.35, spaceAfter: 2 }),
    affiliation: style({ size: 9.5, italic: true, lineHeight: 1.3, spaceAfter: 2 }),
    abstract: style({ size: 10, lineHeight: 1.45, spaceAfter: 6 }),
    h1: style({ font: 'instrument-sans', size: 15, bold: true, lineHeight: 1.25, spaceBefore: 22, spaceAfter: 8 }),
    h2: style({ font: 'instrument-sans', size: 12.5, bold: true, lineHeight: 1.3, spaceBefore: 14, spaceAfter: 6 }),
    h3: style({ font: 'instrument-sans', size: 11, bold: true, lineHeight: 1.3, spaceBefore: 10, spaceAfter: 4 }),
    body: style(),
    quote: style({ italic: true, indent: 24, spaceAfter: 8 }),
    list: style({ indent: 18 }),
    caption: style({ size: 9, italic: true, align: 'center', lineHeight: 1.3, spaceBefore: 4, spaceAfter: 12 }),
    note: style({ size: 9, lineHeight: 1.3, spaceAfter: 2 }),
    references: style({ size: 10, lineHeight: 1.35, spaceAfter: 4, indent: 18 }),
    header: style({ font: 'instrument-sans', size: 8, lineHeight: 1.2, spaceAfter: 0 }),
    footer: style({ font: 'instrument-sans', size: 8, lineHeight: 1.2, spaceAfter: 0 }),
  },
  page: {
    size: 'a4',
    margins: { top: 25, right: 25, bottom: 25, left: 25 },
    titlePage: false,
    numbers: { show: true, from: 1, start: 1, place: 'bottom-center', style: 'arabic' },
    header: '',
    footer: '',
    contents: { show: false, depth: 2, title: '' },
    sectionBreak: false,
  },
  figures: { width: 100, align: 'center', caption: 'below', numbered: false, label: '', border: false },
};

/** What each preset changes from the base sheet (presets are in writing.ts). */
const PRESET_SHEETS: Readonly<Record<string, LayoutPatch>> = {
  thesis: {
    styles: { body: { align: 'justify' } },
    page: { titlePage: true, numbers: { from: 2, start: 2 }, contents: { show: true, depth: 2 } },
  },
  investigation: { page: { contents: { show: true, depth: 1 } } },
  grant: { page: { contents: { show: true, depth: 1 }, numbers: { place: 'bottom-right' } } },
};

const isObj = (v: unknown): v is Record<string, unknown> => typeof v === 'object' && v !== null && !Array.isArray(v);

/** `patch` over `base`: objects merged key by key, `null` taking a key out. Neither is changed. */
function merged<T>(base: T, patch: unknown): T {
  if (!isObj(base) || !isObj(patch)) return base;
  const out: Record<string, unknown> = { ...base };
  for (const [k, v] of Object.entries(patch)) {
    if (v === null) delete out[k];
    else if (isObj(v) && isObj(out[k])) out[k] = merged(out[k], v);
    else out[k] = v;
  }
  return out as T;
}

/** The sheet a preset starts from. */
export function presetLayout(preset: string | undefined): Layout {
  const sheet = preset ? PRESET_SHEETS[preset] : undefined;
  return sheet ? merged(BASE, sheet) : BASE;
}

/** The sheet a board uses: its preset's, with what it changed on top. */
export function layoutOf(writing: { preset?: string; layout?: LayoutPatch }): Layout {
  // A stored change that removed a key still leaves the preset's value: merge over a full sheet.
  return mergedOver(presetLayout(writing.preset), writing.layout);
}

/** Like `merged`, but a `null` restores the base's value instead of leaving the key out. */
function mergedOver<T>(base: T, patch: unknown): T {
  if (!isObj(base) || !isObj(patch)) return base;
  const out: Record<string, unknown> = { ...base };
  for (const [k, v] of Object.entries(patch)) {
    if (v === null || v === undefined) continue;
    out[k] = isObj(v) && isObj(out[k]) ? mergedOver(out[k], v) : v;
  }
  return out as T;
}

/**
 * What a board stores after a change: `stored` with `patch` on top, a `null` taking the
 * setting out (back to the preset), empty objects dropped. Undefined when nothing is left.
 */
export function storedLayout(stored: LayoutPatch | undefined, patch: LayoutPatch): LayoutPatch | undefined {
  const prune = (v: unknown): unknown => {
    if (!isObj(v)) return v;
    const out: Record<string, unknown> = {};
    for (const [k, x] of Object.entries(v)) {
      // A null left over is a reset of something the board never set: nothing to keep.
      const p = x === null ? undefined : prune(x);
      if (p !== undefined && !(isObj(p) && !Object.keys(p).length)) out[k] = p;
    }
    return Object.keys(out).length ? out : undefined;
  };
  return prune(merged(stored ?? {}, patch)) as LayoutPatch | undefined;
}

/**
 * The change that takes a board's stored layout from `after` back to `before` (undo, lot 26):
 * what the change added is taken out (`null`), what it changed or took out is put back.
 * Null when they are the same.
 */
export function layoutUndo(before: LayoutPatch | undefined, after: LayoutPatch | undefined): LayoutPatch | null {
  const back = (b: unknown, a: unknown): unknown => {
    if (isObj(b) && isObj(a)) {
      const out: Record<string, unknown> = {};
      for (const k of new Set([...Object.keys(a), ...Object.keys(b)])) {
        if (!(k in b)) out[k] = null;
        else if (!(k in a)) out[k] = b[k];
        else {
          const d = back(b[k], a[k]);
          if (d !== undefined) out[k] = d;
        }
      }
      return Object.keys(out).length ? out : undefined;
    }
    return JSON.stringify(a) === JSON.stringify(b) ? undefined : b;
  };
  return (back(before ?? {}, after ?? {}) as LayoutPatch | undefined) ?? null;
}

// ---- Checking a change ------------------------------------------------------------------------

/** A change to the layout that cannot be stored; the message is for the person, or the AI. */
export class LayoutError extends Error {}

const fail = (m: string): never => { throw new LayoutError(m); };
const STYLE_KEYS: ReadonlySet<string> = new Set(['font', 'size', 'bold', 'italic', 'underline', 'color', 'caps', 'align', 'lineHeight', 'spaceBefore', 'spaceAfter', 'indent', 'firstLine']);

/** A number in [min, max], kept to a step: points to the half, multiples to the hundredth. */
function num(v: unknown, [min, max]: readonly [number, number], step: number, what: string): number {
  const n = typeof v === 'number' ? v : typeof v === 'string' && v.trim() !== '' ? Number(v) : NaN;
  if (!Number.isFinite(n) || n < min || n > max) return fail(`${what} is a number from ${min} to ${max}.`);
  return Number((Math.round(n / step) * step).toFixed(2));
}
const bool = (v: unknown, what: string): boolean => (typeof v === 'boolean' ? v : fail(`${what} is true or false.`));
const oneOf = <T extends string>(v: unknown, ids: readonly { id: T }[], what: string): T =>
  (ids.some((x) => x.id === v) ? (v as T) : fail(`${what} is one of ${ids.map((x) => x.id).join(', ')}.`));
const line = (v: unknown, max: number, what: string): string => {
  if (typeof v !== 'string') return fail(`${what} is text.`);
  const s = v.replace(/\s+/g, ' ').trim();
  return s.length > max ? fail(`${what} is at most ${max} characters.`) : s;
};

function cleanStyle(raw: unknown, kind: string): Partial<TextStyle> | null {
  if (raw === null) return null;
  if (!isObj(raw)) return fail(`The ${kind} style is an object.`);
  const out: Record<string, unknown> = {};
  for (const [k, v] of Object.entries(raw)) {
    if (!STYLE_KEYS.has(k)) fail(`A text style has no "${k}". It has ${[...STYLE_KEYS].join(', ')}.`);
    if (v === null) { out[k] = null; continue; }
    const what = `The ${kind} ${k}`;
    switch (k) {
      case 'font': out.font = isFontId(v) ? v : fail(`${what} is one of the fonts listed.`); break;
      case 'size': out.size = num(v, LAYOUT_LIMITS.size, 0.5, what); break;
      case 'lineHeight': out.lineHeight = num(v, LAYOUT_LIMITS.lineHeight, 0.05, what); break;
      case 'spaceBefore': case 'spaceAfter': out[k] = num(v, LAYOUT_LIMITS.space, 0.5, what); break;
      case 'indent': out.indent = num(v, LAYOUT_LIMITS.indent, 0.5, what); break;
      case 'firstLine': out.firstLine = num(v, LAYOUT_LIMITS.firstLine, 0.5, what); break;
      case 'bold': case 'italic': case 'underline': out[k] = bool(v, what); break;
      case 'color': {
        const c = typeof v === 'string' ? v.trim().toLowerCase() : '';
        out.color = c === '' || /^#[0-9a-f]{6}$/.test(c) ? c : /^#[0-9a-f]{3}$/.test(c) ? `#${[...c.slice(1)].map((x) => x + x).join('')}` : fail(`${what} is a colour like #1a2b3c, or "" for the ink.`);
        break;
      }
      case 'caps': out.caps = oneOf(v, CAPS, what); break;
      case 'align': out.align = oneOf(v, ALIGNS, what); break;
    }
  }
  return out as Partial<TextStyle>;
}

function cleanPage(raw: unknown): DeepPartial<PageLayout> | null {
  if (raw === null) return null;
  if (!isObj(raw)) return fail('The page is an object.');
  const out: Record<string, unknown> = {};
  const sub = (v: unknown, what: string, each: (k: string, x: unknown) => unknown, keys: readonly string[]): Record<string, unknown> | null => {
    if (v === null) return null;
    if (!isObj(v)) return fail(`${what} is an object.`);
    const o: Record<string, unknown> = {};
    for (const [k, x] of Object.entries(v)) {
      if (!keys.includes(k)) fail(`${what} has no "${k}". It has ${keys.join(', ')}.`);
      o[k] = x === null ? null : each(k, x);
    }
    return o;
  };
  for (const [k, v] of Object.entries(raw)) {
    if (v === null) { out[k] = null; continue; }
    switch (k) {
      case 'size': out.size = oneOf(v, PAGE_SIZES, 'The page size'); break;
      case 'titlePage': out.titlePage = bool(v, 'The title page'); break;
      case 'sectionBreak': out.sectionBreak = bool(v, 'Each section on a new page'); break;
      case 'header': case 'footer': out[k] = line(v, LAYOUT_LIMITS.line, `The ${k}`); break;
      case 'margins':
        out.margins = sub(v, 'The margins', (m, x) => num(x, LAYOUT_LIMITS.margin, 0.5, `The ${m} margin (mm)`), ['top', 'right', 'bottom', 'left']);
        break;
      case 'numbers':
        out.numbers = sub(v, 'The page numbers', (m, x) => {
          switch (m) {
            case 'show': return bool(x, 'Showing page numbers');
            case 'from': return num(x, LAYOUT_LIMITS.from, 1, 'The first numbered page');
            case 'start': return num(x, LAYOUT_LIMITS.start, 1, 'The first number');
            case 'place': return oneOf(x, NUMBER_PLACES, 'Where the number goes');
            default: return oneOf(x, NUMBER_STYLES, 'The numbers');
          }
        }, ['show', 'from', 'start', 'place', 'style']);
        break;
      case 'contents':
        out.contents = sub(v, 'The table of contents', (m, x) => {
          switch (m) {
            case 'show': return bool(x, 'Showing a table of contents');
            case 'depth': return num(x, [1, 3], 1, 'How deep the contents go');
            default: return line(x, LAYOUT_LIMITS.contentsTitle, 'The title of the contents');
          }
        }, ['show', 'depth', 'title']);
        break;
      default: fail(`The page has no "${k}". It has size, margins, titlePage, numbers, header, footer, contents and sectionBreak.`);
    }
  }
  return out as DeepPartial<PageLayout>;
}

const FIGURE_KEYS = ['width', 'align', 'caption', 'numbered', 'label', 'border'];

function cleanFigures(raw: unknown): DeepPartial<FigureLayout> | null {
  if (raw === null) return null;
  if (!isObj(raw)) return fail('The figures are an object.');
  const out: Record<string, unknown> = {};
  for (const [k, v] of Object.entries(raw)) {
    if (v === null) { out[k] = null; continue; }
    switch (k) {
      case 'width': out.width = num(v, LAYOUT_LIMITS.figureWidth, 1, 'The figures\' width (percent of the text width)'); break;
      case 'align': out.align = oneOf(v, FIGURE_ALIGNS, 'The figures\' alignment'); break;
      case 'caption': out.caption = oneOf(v, CAPTION_PLACES, 'Where the captions go'); break;
      case 'numbered': out.numbered = bool(v, 'Numbering the figures'); break;
      case 'border': out.border = bool(v, 'A border around pictures'); break;
      case 'label': out.label = line(v, LAYOUT_LIMITS.figureLabel, 'The figures\' label'); break;
      default: fail(`The figures have no "${k}". They have ${FIGURE_KEYS.join(', ')}.`);
    }
  }
  return out as DeepPartial<FigureLayout>;
}

/** Checks a capsule's own display (lot 34); null takes it away. */
export function cleanDisplay(raw: unknown): CapsuleDisplay | null {
  if (raw === null) return null;
  if (!isObj(raw)) return fail('A display is an object with width, align, breakBefore, keep, wrap and space.');
  const out: CapsuleDisplay = {};
  for (const [k, v] of Object.entries(raw)) {
    if (v === null || v === undefined) continue;
    switch (k) {
      case 'width': out.width = num(v, LAYOUT_LIMITS.figureWidth, 1, 'The figure\'s width (percent of the text width)'); break;
      case 'align': out.align = oneOf(v, FIGURE_ALIGNS, 'The figure\'s alignment'); break;
      case 'breakBefore': if (bool(v, 'A page break before it')) out.breakBefore = true; break;
      case 'keep': if (bool(v, 'Keeping the figure with its text')) out.keep = true; break;
      case 'wrap': if (bool(v, 'Text around the figure')) out.wrap = true; break;
      case 'space': { const n = num(v, LAYOUT_LIMITS.figureSpace, 1, 'The room around the figure (points)'); if (n) out.space = n; break; }
      default: fail(`A display has no "${k}". It has width, align, breakBefore, keep, wrap and space.`);
    }
  }
  return Object.keys(out).length ? out : null;
}

/** The widest a figure the text wraps around may be (lot 36), in percent of the text width. */
export const WRAP_MAX_WIDTH = 70;

/**
 * A figure's display: its capsule's own over the layout's (lot 34). `wrap` (lot 36) holds
 * only for a figure on a side and narrower than the text; it is then at most 70% wide.
 */
export function figureDisplay(layout: Layout, own: CapsuleDisplay | undefined): { width: number; align: FigureAlign; border: boolean; caption: CaptionPlace; wrap: boolean; keep: boolean; space: number } {
  const align = own?.align ?? layout.figures.align;
  const width = own?.width ?? layout.figures.width;
  const wrap = Boolean(own?.wrap) && align !== 'center';
  return { width: wrap ? Math.min(width, WRAP_MAX_WIDTH) : width, align, border: layout.figures.border, caption: layout.figures.caption, wrap, keep: Boolean(own?.keep), space: own?.space ?? 0 };
}

/** Where a figure sits, as CSS for its frame: its width, and its side (or the middle); floated when the text wraps around it (lot 36). */
export function figureCss(d: { width: number; align: FigureAlign; wrap?: boolean; space?: number }): Record<string, string> {
  // Lot 37: a figure's own room, added to the gaps it has anyway.
  const plus = (base: string) => (d.space ? `calc(${base} + ${d.space}pt)` : base);
  if (d.wrap) {
    const left = d.align === 'left';
    return {
      width: `${d.width}%`, float: left ? 'left' : 'right',
      // The gap to the text beside it, and under it before the text runs full width again.
      'margin-left': left ? '0' : plus('2em'), 'margin-right': left ? plus('2em') : '0', 'margin-top': plus('0.4em'), 'margin-bottom': plus('1.2em'),
    };
  }
  return {
    width: `${d.width}%`,
    'margin-left': d.align === 'left' ? '0' : 'auto',
    'margin-right': d.align === 'right' ? '0' : 'auto',
    // Padding, so it adds to the margins the page's style sheet gives a figure.
    ...(d.space ? { 'padding-top': `${d.space}pt`, 'padding-bottom': `${d.space}pt` } : {}),
  };
}

/** Checks a change to the layout and returns it normalized (numbers rounded, colours lowercased). */
export function cleanLayoutPatch(raw: unknown): LayoutPatch {
  if (!isObj(raw)) return fail('The layout is an object with styles, page and figures.');
  const out: LayoutPatch = {};
  for (const [k, v] of Object.entries(raw)) {
    if (k === 'styles') {
      if (v === null) { out.styles = null; continue; }
      if (!isObj(v)) fail('The styles are an object, by text type.');
      const styles: Record<string, unknown> = {};
      for (const [kind, s] of Object.entries(v as Record<string, unknown>)) {
        if (!KIND_IDS.has(kind)) fail(`There is no text type "${kind}". The types are ${[...KIND_IDS].join(', ')}.`);
        styles[kind] = cleanStyle(s, kind);
      }
      out.styles = styles as LayoutPatch['styles'];
    } else if (k === 'page') {
      out.page = cleanPage(v) as LayoutPatch['page'];
    } else if (k === 'figures') {
      out.figures = cleanFigures(v) as LayoutPatch['figures'];
    } else {
      fail(`The layout has no "${k}". It has styles, page and figures.`);
    }
  }
  return out;
}

/** The kinds and parts a change touches, for its description in the history. */
export function layoutChangeParts(patch: LayoutPatch): string[] {
  const parts: string[] = [];
  const styles = patch.styles === null ? null : patch.styles;
  if (patch.styles === null) parts.push('every text style');
  else if (styles) for (const k of Object.keys(styles)) parts.push(TEXT_KINDS.find((x) => x.id === k)?.label.toLowerCase() ?? k);
  if (patch.page === null) parts.push('the page');
  else if (patch.page) for (const k of Object.keys(patch.page)) parts.push(k === 'titlePage' ? 'title page' : k === 'numbers' ? 'page numbers' : k === 'contents' ? 'table of contents' : k === 'sectionBreak' ? 'section breaks' : k);
  if (patch.figures !== undefined) parts.push('figures');
  return parts;
}

// ---- Showing it ---------------------------------------------------------------------------------

/**
 * A text style as CSS declarations (property names as in CSS). Lists and references take
 * their indent as padding, the references hanging. The colour comes out only when set, so
 * the text keeps the ink of where it is shown otherwise.
 */
export function styleCss(s: TextStyle, kind: TextKind): Record<string, string> {
  const css: Record<string, string> = {
    'font-family': cssFamily(s.font),
    'font-size': `${s.size}pt`,
    'font-weight': s.bold ? '700' : '400',
    'font-style': s.italic ? 'italic' : 'normal',
    'text-decoration': s.underline ? 'underline' : 'none',
    'text-transform': s.caps === 'all' ? 'uppercase' : 'none',
    'font-variant-caps': s.caps === 'small' ? 'small-caps' : 'normal',
    'text-align': s.align,
    'line-height': String(s.lineHeight),
    'margin-top': `${s.spaceBefore}pt`,
    'margin-bottom': `${s.spaceAfter}pt`,
  };
  if (kind === 'list') css['padding-left'] = `${s.indent}pt`;
  else if (kind === 'references') { css['padding-left'] = `${s.indent}pt`; css['text-indent'] = `-${s.indent}pt`; }
  else if (s.indent) css['margin-left'] = `${s.indent}pt`;
  // Lot 34: the first line further in (the references' hanging indent stays theirs).
  if (s.firstLine && kind !== 'references') css['text-indent'] = `${s.firstLine}pt`;
  if (s.color) css.color = s.color;
  return css;
}

/** CSS declarations as one `style` attribute's text. */
export const cssText = (css: Readonly<Record<string, string>>): string => Object.entries(css).map(([k, v]) => `${k}:${v}`).join(';');

/** The fonts a layout uses, each once, in the order of the text types. */
export function layoutFonts(layout: Layout): FontId[] {
  return [...new Set(TEXT_KINDS.map((k) => layout.styles[k.id].font))];
}

/** "{title}" in a header or footer, filled in. */
export const pageLine = (text: string, title: string): string => text.replaceAll('{title}', title);

/** A page number as a layout writes it: 1, 2, 3 or i, ii, iii. */
export function pageNumberText(n: number, style: NumberStyle): string {
  if (style === 'arabic' || n < 1) return String(n);
  const marks: [number, string][] = [[1000, 'm'], [900, 'cm'], [500, 'd'], [400, 'cd'], [100, 'c'], [90, 'xc'], [50, 'l'], [40, 'xl'], [10, 'x'], [9, 'ix'], [5, 'v'], [4, 'iv'], [1, 'i']];
  let out = '';
  let left = n;
  for (const [v, s] of marks) while (left >= v) { out += s; left -= v; }
  return out;
}

/** What an AI app is told about the layout (the connector's read_layout and set_layout). */
export const LAYOUT_GUIDE = `A project's layout has two parts.
"styles": one entry per text type (${TEXT_KINDS.map((k) => k.id).join(', ')}), each with font (one of the fonts listed), size (points, ${LAYOUT_LIMITS.size.join(' to ')}), bold, italic, underline (true or false), color ("#rrggbb", or "" for the ink), caps (none, all, small), align (left, center, right, justify), lineHeight (a multiple of the size, ${LAYOUT_LIMITS.lineHeight.join(' to ')}), spaceBefore and spaceAfter (points), indent (points from the left margin).
"page": size (a4 or letter), margins ({top, right, bottom, left} in millimetres, ${LAYOUT_LIMITS.margin.join(' to ')}), titlePage (the title alone on the first page), numbers ({show, from: the first page that shows a number, counting the title page and the contents; start: the number it shows; place: bottom-center, bottom-right, bottom-left, top-center, top-right or top-left; style: arabic or roman}), header and footer (one line on every page but the title page; "{title}" is the piece's title), contents ({show, depth: 1 to 3 heading levels, title: "" for the word in the piece's language}), sectionBreak (each section starts a new page).
"figures": how pictures and charts sit: width (percent of the text width, ${LAYOUT_LIMITS.figureWidth.join(' to ')}), align (left, center, right), caption (below or above), numbered ("Figure 1." before each caption), label (the word before the number, "" for "Figure" in the piece's language), border (a thin line around pictures).
A text style's firstLine (points, ${LAYOUT_LIMITS.firstLine.join(' to ')}) sets the first line of each paragraph further in.
One figure's own width and alignment, a page break before any block, and keeping a figure on the same page as its text are set on its capsule with change_board: {"op": "updateCapsule", "id": "<capsule id>", "patch": {"display": {"width": 40, "align": "right", "wrap": true, "breakBefore": true, "keep": true}}}; "wrap" lets the text run beside a figure on the left or the right (at most 70% wide), and the text of the blocks after it too; "space" adds room around one figure, in points (0 to 72): above and below it, and beside it when the text wraps; "display": null takes them away. A figure's caption is the capsule's "caption" field.
A section starts a new page with {"op": "updateTopic", "id": "<topic id>", "patch": {"newPage": true}}. The subtitle, authors and abstract shown under the title are writing settings: {"op": "updateWriting", "patch": {"subtitle": "...", "authors": [{"name": "Ada Lovelace", "affiliation": "University of London"}, {"name": "Charles Babbage"}], "abstract": "..."}}; the authors in order, an affiliation shared by several written once, numbered when there are more than one. Their look is the subtitle, authors, affiliation and abstract text types.
A change gives only what changes, as nested objects; null puts a setting back to the preset's.`;
