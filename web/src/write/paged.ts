// Real pages (lot 28): Paged.js (MIT) cuts the piece into pages of the project's paper, with
// its notes at the foot of their page, and the PDF is printed from the same pages. Loaded only
// when a preview opens.
//
// Paged.js puts its CSS in <style> elements, which the app's Content-Security-Policy refuses
// (`style-src 'self'`). Its Polisher is patched here to adopt constructed style sheets
// instead, which the policy does not govern, so the preview works on the server as it does
// in development without loosening the policy.

import { pageLine, pageNumberText, PAGE_SIZES, type Layout } from '@paperclip/core/layout';

type PagedModule = typeof import('pagedjs');
type Handle = { remove(): void };

let loaded: Promise<PagedModule> | null = null;

function adopt(text: string): Handle {
  const sheet = new CSSStyleSheet();
  sheet.replaceSync(text);
  document.adoptedStyleSheets = [...document.adoptedStyleSheets, sheet];
  return { remove: () => { document.adoptedStyleSheets = document.adoptedStyleSheets.filter((s) => s !== sheet); } };
}

/** Paged.js, its CSS going into constructed style sheets. */
export function loadPaged(): Promise<PagedModule> {
  loaded ??= import('pagedjs').then((m) => {
    type P = { inserted: Handle[]; styleEl: Handle | null; styleSheet: CSSStyleSheet };
    const proto = m.Polisher.prototype as unknown as P & { insert(text: string): Handle; setup(): CSSStyleSheet };
    const setup = proto.setup;
    proto.insert = function insert(this: P, text: string) {
      const handle = adopt(text);
      this.inserted.push(handle);
      return handle;
    };
    proto.setup = function patchedSetup(this: P) {
      // The original inserts Paged.js's base styles (through `insert`, above), then puts an
      // empty <style> in the page for the rules it adds one by one: keep that one out of the
      // page (the policy would refuse it) and give it a constructed sheet instead.
      const head = document.head;
      const append = head.appendChild;
      head.appendChild = function appendChild<T extends Node>(this: HTMLHeadElement, node: T): T {
        return node instanceof HTMLStyleElement ? node : (append.call(this, node) as T);
      };
      try {
        setup.call(this);
      } finally {
        head.appendChild = append;
      }
      const sheet = new CSSStyleSheet();
      document.adoptedStyleSheets = [...document.adoptedStyleSheets, sheet];
      this.styleEl = { remove: () => { document.adoptedStyleSheets = document.adoptedStyleSheets.filter((s) => s !== sheet); } };
      this.styleSheet = sheet;
      return sheet;
    };
    return m;
  });
  return loaded;
}

/** The page's own CSS for Paged.js: the paper and its margins, notes at the foot of the page, breaks. */
export function pageCss(layout: Layout): string {
  const p = layout.page;
  const size = PAGE_SIZES.find((s) => s.id === p.size) ?? PAGE_SIZES[0];
  const m = p.margins;
  return `
@page { size: ${size.width}mm ${size.height}mm; margin: ${m.top}mm ${m.right}mm ${m.bottom}mm ${m.left}mm;
  @footnote { float: bottom; border-top: 0.5pt solid var(--color-sheet-ink); padding-top: 4pt; margin-top: 8pt; } }
.paged-note { float: footnote; }
::footnote-call { content: counter(footnote); vertical-align: super; font-size: 0.7em; line-height: 0; }
::footnote-marker { content: counter(footnote-marker) ". "; }
.paged-title-page { break-after: page; }
.paged-contents { break-after: page; }
.paged-piece h2, .paged-piece h3, .paged-piece h4 { break-after: avoid; }
.paged-piece figure, .paged-piece .print-table { break-inside: avoid; }
.paged-piece .paged-break { break-before: page; }
/* Lot 36: a figure kept with its text stays on the page of the text's first lines; long links
   in notes and references wrap. Lot 37: the text after a figure on a side runs beside it,
   from the blocks that follow too, until the next figure or the end of the section. */
.paged-piece .paged-keep > figure { break-after: avoid; }
.paged-piece .paged-keep > .block__text > :first-child { break-before: avoid; }
.paged-note, .paged-piece .piece__refs li { overflow-wrap: anywhere; }
.paged-piece .piece__section { display: flow-root; }
.paged-piece .print-block--figure { clear: both; }
.paged-piece figcaption { overflow-wrap: anywhere; }
${layout.page.sectionBreak ? '.paged-piece .piece__section + .piece__section:not(.piece__section--hidden) { break-before: page; }\n' : ''}`;
}

/** Where a margin line goes: the place a page number takes, or the header's and footer's middle. */
export type Slot = 'top-left' | 'top-center' | 'top-right' | 'bottom-left' | 'bottom-center' | 'bottom-right';

/** The number a page shows (1-based index), or "" before the first numbered page. */
export function pageNumberAt(layout: Layout, index: number): string {
  const n = layout.page.numbers;
  return n.show && index >= n.from ? pageNumberText(n.start + index - n.from, n.style) : '';
}

/**
 * What a page's margins show (1-based index): the header, the footer and the number, joined
 * where they share a place; nothing on the title page.
 */
export function pageMarks(layout: Layout, title: string, index: number): Map<Slot, { kind: 'header' | 'footer'; text: string }> {
  const p = layout.page;
  const marks = new Map<Slot, { kind: 'header' | 'footer'; text: string }>();
  if (p.titlePage && index === 1) return marks;
  const put = (slot: Slot, kind: 'header' | 'footer', text: string) => {
    if (!text) return;
    const at = marks.get(slot);
    marks.set(slot, { kind: at?.kind ?? kind, text: at ? `${at.text}  ·  ${text}` : text });
  };
  put('top-center', 'header', pageLine(p.header, title));
  put('bottom-center', 'footer', pageLine(p.footer, title));
  put(p.numbers.place, p.numbers.place.startsWith('top') ? 'header' : 'footer', pageNumberAt(layout, index));
  return marks;
}

/**
 * What Paged.js leaves to the app, done on its pages once they are cut: the header, the footer
 * and the page numbers (pageMarks), and the page numbers in the table of contents, read from
 * where each heading landed. `styleOf` gives a margin line's style.
 */
export function decoratePages(root: HTMLElement, layout: Layout, title: string, styleOf: (kind: 'header' | 'footer') => Partial<CSSStyleDeclaration>): number {
  const pages = [...root.querySelectorAll<HTMLElement>('.pagedjs_page')];
  pages.forEach((page, i) => {
    page.querySelectorAll('.paged-margin').forEach((x) => x.remove());
    for (const [slot, mark] of pageMarks(layout, title, i + 1)) {
      const el = document.createElement('div');
      el.className = `paged-margin paged-margin--${slot}`;
      el.textContent = mark.text;
      Object.assign(el.style, styleOf(mark.kind), { margin: '0' });
      page.append(el);
    }
  });
  // The contents' page numbers: the page each heading landed on.
  root.querySelectorAll<HTMLElement>('[data-paged-target]').forEach((cell) => {
    const target = root.querySelector(`[id="${CSS.escape(cell.dataset.pagedTarget!)}"]`);
    const page = target?.closest<HTMLElement>('.pagedjs_page');
    const index = page ? pages.indexOf(page) + 1 : 0;
    cell.textContent = index ? pageNumberAt(layout, index) || String(index) : '';
  });
  return pages.length;
}
