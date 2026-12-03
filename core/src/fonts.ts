// The fonts a document's styles may use (lot 26): twelve free families (SIL Open Font
// License), served by paperclip itself, since the Content-Security-Policy lets fonts come
// from the site only. scripts/doc-fonts.mjs fetches their files into web/src/public/doc-fonts/.
// Each has regular and bold, upright and italic: a style's bold and italic are real faces.

export type FontKind = 'serif' | 'sans' | 'mono';

export const FONTS = [
  { id: 'newsreader', family: 'Newsreader', kind: 'serif' },
  { id: 'source-serif-4', family: 'Source Serif 4', kind: 'serif' },
  { id: 'eb-garamond', family: 'EB Garamond', kind: 'serif' },
  { id: 'lora', family: 'Lora', kind: 'serif' },
  { id: 'merriweather', family: 'Merriweather', kind: 'serif' },
  { id: 'crimson-pro', family: 'Crimson Pro', kind: 'serif' },
  { id: 'instrument-sans', family: 'Instrument Sans', kind: 'sans' },
  { id: 'inter', family: 'Inter', kind: 'sans' },
  { id: 'source-sans-3', family: 'Source Sans 3', kind: 'sans' },
  { id: 'ibm-plex-sans', family: 'IBM Plex Sans', kind: 'sans' },
  { id: 'work-sans', family: 'Work Sans', kind: 'sans' },
  { id: 'ibm-plex-mono', family: 'IBM Plex Mono', kind: 'mono' },
] as const satisfies readonly { id: string; family: string; kind: FontKind }[];

export type FontId = (typeof FONTS)[number]['id'];
export type Font = (typeof FONTS)[number];

export const FONT_IDS: ReadonlySet<string> = new Set(FONTS.map((f) => f.id));
export const isFontId = (v: unknown): v is FontId => typeof v === 'string' && FONT_IDS.has(v);
export const fontOf = (id: FontId): Font => FONTS.find((f) => f.id === id) ?? FONTS[0];

const FALLBACK: Record<FontKind, string> = { serif: 'Georgia, serif', sans: 'system-ui, sans-serif', mono: 'ui-monospace, monospace' };

/** The CSS font-family of a font, with what to use while it loads or where it is missing. */
export const cssFamily = (id: FontId): string => {
  const f = fontOf(id);
  return `"${f.family}", ${FALLBACK[f.kind]}`;
};

/**
 * Where a face of a font is served. `woff` (Latin) is what the Word export turns into
 * TrueType; pages use `woff2`, in Latin and Latin Extended.
 */
export function fontFile(id: FontId, bold: boolean, italic: boolean, format: 'woff' | 'woff2', subset: 'latin' | 'latin-ext' = 'latin'): string {
  return `/doc-fonts/${id}/${id}-${subset}-${bold ? 700 : 400}-${italic ? 'italic' : 'normal'}.${format}`;
}
