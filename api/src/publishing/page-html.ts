// A published piece as an HTML page (lot 9), rendered from its snapshot on each visit. Every
// word on it comes from people (the piece, the sources, the data), so everything is
// escaped: the text is rendered from core's Markdown tree, which has no node for HTML and
// only http(s) and mailto links. A chart is its still picture plus its data in a JSON
// island, which the reader script (web/src/reader) turns into the interactive chart; with
// no script, the picture stays. Notes link both ways.

import { drawChart, escapeHtml, type ChartTheme } from '@paperclip/core/chart-option';
import { cssText, figureCss, figureDisplay, styleCss, type CapsuleDisplay, type Layout, type TextKind } from '@paperclip/core/layout';
import { parseInline, type Inline, type MdBlock } from '@paperclip/core/markdown';
import { readingMinutes, type Audience, type PublishedBlock, type PublishedFigure, type Snapshot } from '@paperclip/core/publishing';
import { bylineOf, pieceTerms } from '@paperclip/core/writing';

export type PageContext = {
  appUrl: string;
  assets: 'built' | 'dev';
  id: string;
  slug: string;
  version: number;
  audience: Audience;
  publishedAt: string;
  updatedAt: string;
  /** Lot 5: the author's name, on a page for friends only; a page for strangers names nobody. */
  author: string | null;
  /** Lot 6: the piece's language, from its snapshot; English when absent. */
  lang?: string;
};

/** The address of a published piece. */
export const pageUrl = (appUrl: string, id: string, slug: string) => `${appUrl}/a/${id}-${slug}`;
/** The address of one of its files; the version in it changes with each publish. */
export const fileUrl = (id: string, version: number, name: string) => `/a/${id}/${version}/${name}`;

/**
 * What the page may load: its own scripts and styles only. Style attributes are allowed
 * because the charts set them (ECharts' tooltips); scripts stay strict. While developing,
 * Vite injects styles and keeps a socket open.
 */
export function pageCsp(assets: PageContext['assets']): string {
  return [
    "default-src 'none'",
    "script-src 'self'",
    assets === 'dev' ? "style-src 'self' 'unsafe-inline'" : "style-src 'self'",
    "style-src-attr 'unsafe-inline'",
    "img-src 'self' data: blob:",
    // The reading fonts, served by the app (lot 11).
    "font-src 'self'",
    assets === 'dev' ? "connect-src 'self' ws:" : "connect-src 'self'",
    "base-uri 'none'",
    "form-action 'none'",
    "frame-ancestors 'none'",
  ].join('; ');
}

const e = escapeHtml;

/** Tables and big numbers are laid out here; they take no colour from the theme. */
const PLAIN: ChartTheme = {
  palette: [], muted: '', sequential: ['', ''], diverging: ['', '', ''], text: '', faint: '', grid: '', axis: '', surface: '', font: '',
};

/** "2 December 2026" or "2 décembre 2026", in UTC, the same on every server. */
export function dayOf(iso: string, lang?: string): string {
  const [y, m, d] = iso.slice(0, 10).split('-').map(Number);
  return `${d} ${pieceTerms(lang).months[m - 1]} ${y}`;
}

// ---- Text ---------------------------------------------------------------------------------

function inline(nodes: readonly Inline[]): string {
  return nodes.map((n) => {
    switch (n.t) {
      case 'text': return e(n.v);
      case 'br': return '<br>';
      case 'em': return `<em>${inline(n.c)}</em>`;
      case 'strong': return `<strong>${inline(n.c)}</strong>`;
      case 'link': return `<a href="${e(n.href)}" rel="nofollow ugc noopener">${inline(n.c)}</a>`;
      // Lot 27: a note of the author's, called where it was written, listed with the others.
      case 'ref': return `<sup class="note-call"><a href="#note-${n.n}" id="call-${n.n}" aria-label="Note ${n.n}">${n.n}</a></sup>`;
      case 'note': return '';
      // Lot 36: an assembled piece resolves cross-references; one left over shows as written.
      case 'xref': return e(`{${n.kind}:${n.id}}`);
    }
  }).join('');
}

const line = (md: string) => inline(parseInline(md));

/** Markdown blocks, with `after` (a note call or a citation mark) at the end of the last one. */
/**
 * A kind of text's style (lot 26) as attributes: ` style="..."`, and `data-colored` when the
 * style sets a colour, which the reader drops on a dark screen. Nothing for a piece
 * published before lot 26, which keeps the reader's look.
 */
type Styler = (kind: TextKind) => string;
function stylerOf(layout: Layout | undefined): Styler {
  if (!layout) return () => '';
  // A text type added later (lot 37: the front matter's) is missing from older snapshots' sheets.
  return (kind) => (!layout.styles[kind] ? '' : ` style="${e(cssText(styleCss(layout.styles[kind], kind)))}"${layout.styles[kind].color ? ' data-colored' : ''}`);
}

function blocks(list: readonly MdBlock[], after: string, st: Styler): string {
  return list.map((b, i) => {
    const tail = i === list.length - 1 ? after : '';
    switch (b.t) {
      case 'p': return `<p${st('body')}>${inline(b.c)}${tail}</p>`;
      // A heading 3 (lot 27) is an <h4>; pieces published before lot 27 have no level and keep their <h3>.
      case 'h': return b.level === 3 ? `<h4${st('h3')}>${inline(b.c)}${tail}</h4>` : `<h3${st(b.level === 2 ? 'h2' : 'h3')}>${inline(b.c)}${tail}</h3>`;
      case 'quote': return `<blockquote${st('quote')}><p>${inline(b.c)}${tail}</p></blockquote>`;
      case 'list': {
        const tag = b.ordered ? 'ol' : 'ul';
        return `<${tag}${st('list')}>${b.items.map((item, j) => `<li>${inline(item)}${j === b.items.length - 1 ? tail : ''}</li>`).join('')}</${tag}>`;
      }
    }
  }).join('');
}

function citeOf(b: PublishedBlock): string {
  if (!b.cite) return '';
  if ('note' in b.cite) return `<sup class="note-call"><a href="#note-${b.cite.note}" id="call-${b.cite.note}" aria-label="Note ${b.cite.note}">${b.cite.note}</a></sup>`;
  return ` <span class="cite-mark">${line(b.cite.mark)}</span>`;
}

// ---- Figures ------------------------------------------------------------------------------

const caption = (md: string, st: Styler = () => '') => (md ? `<figcaption class="chart__caption"${st('caption')}>${line(md)}</figcaption>` : '');

/**
 * Where a figure sits (lot 34): its frame's width and side as a style, a border class,
 * and whether its caption goes above. Nothing on pieces published before lot 34.
 */
type Placed = { attrs: string; above: boolean };
function placedOf(layout: Layout | undefined, own: CapsuleDisplay | undefined): Placed {
  if (!layout?.figures) return { attrs: '', above: false };
  const shown = figureDisplay(layout, own);
  return { attrs: ` style="${e(cssText(figureCss(shown)))}"${shown.border ? ' data-border' : ''}`, above: shown.caption === 'above' };
}
/** A figure's content with its caption above or below it. */
const withCaption = (content: string, cap: string, p: Placed) => (p.above ? cap + content : content + cap);

function chartFigure(f: Extract<PublishedFigure, { kind: 'chart' }>, n: number, ctx: PageContext, st: Styler, p: Placed): string {
  const { chart, table } = f;
  const label = chart.title || pieceTerms(ctx.lang).chart;
  const head = chart.title || chart.subtitle
    ? `<div class="chart__head">${chart.title ? `<p class="chart__title">${e(chart.title)}</p>` : ''}${chart.subtitle ? `<p class="chart__subtitle">${e(chart.subtitle)}</p>` : ''}</div>`
    : '';
  const drawn = drawChart(chart, table, PLAIN);
  const notes = (list: readonly string[]) => (list.length ? `<ul class="chart__notes">${list.map((x) => `<li>${e(x)}</li>`).join('')}</ul>` : '');
  switch (drawn.type) {
    case 'problems':
      return `<p class="figure-missing">[${e(label)}: ${e(drawn.problems[0] ?? 'it cannot be drawn')}]</p>`;
    case 'number':
      return `<figure class="chart"${p.attrs}>${withCaption(`${head}<div class="chart-number"><span class="chart-number__value">${e(drawn.value)}</span>`
        + `${drawn.label ? `<span class="chart-number__label">${e(drawn.label)}</span>` : ''}`
        + `${drawn.change ? `<span class="chart-number__change" data-trend="${drawn.trend}">${e(drawn.change)}</span>` : ''}</div>`, caption(f.caption, st), p)}`
        + `${notes(drawn.notes)}</figure>`;
    case 'table':
      return `<figure class="chart"${p.attrs}>${withCaption(`${head}<div class="chart-table"><table><thead><tr>${drawn.columns.map((c) => `<th data-type="${e(c.type)}">${e(c.name)}</th>`).join('')}</tr></thead>`
        + `<tbody>${drawn.rows.map((r) => `<tr>${r.map((v, j) => `<td data-type="${e(drawn.columns[j]?.type ?? 'text')}">${e(v)}</td>`).join('')}</tr>`).join('')}</tbody></table></div>`, caption(f.caption, st), p)}`
        + `${notes(drawn.notes)}</figure>`;
    case 'echarts': {
      // The island is JSON in a script element: "<" is escaped so no text in it can close the element.
      const data = JSON.stringify({ chart, table }).replace(/</g, '\\u003c').replace(/>/g, '\\u003e').replace(/&/g, '\\u0026');
      const still = f.still
        ? `<img class="chart__still" src="${e(fileUrl(ctx.id, ctx.version, f.still))}" alt="${e(label)}" width="960" height="600" loading="lazy" decoding="async">`
        : `<p class="figure-missing">[${e(label)}]</p>`;
      return `<figure class="chart" data-chart="chart-data-${n}"${p.attrs}>${withCaption(`${head}<div class="chart__drawing">${still}</div>`, caption(f.caption, st), p)}`
        + `${notes(drawn.notes)}<script type="application/json" id="chart-data-${n}">${data}</script></figure>`;
    }
  }
}

function figure(f: PublishedFigure, n: number, ctx: PageContext, st: Styler, p: Placed): string {
  switch (f.kind) {
    case 'chart': return chartFigure(f, n, ctx, st, p);
    case 'image':
      return `<figure class="figure"${p.attrs}>${withCaption(`<img src="${e(fileUrl(ctx.id, ctx.version, f.file))}" alt="${e(f.alt)}" loading="lazy" decoding="async">`, caption(f.caption, st), p)}</figure>`;
    case 'link':
      return `<figure class="figure figure--link"${p.attrs}>${withCaption(`<p><a href="${e(f.href)}" rel="nofollow noopener noreferrer">${e(f.alt || 'A picture')}</a> (a picture on another site)</p>`, caption(f.caption, st), p)}</figure>`;
    case 'missing':
      return `<p class="figure-missing">[${e(f.alt)}: ${e(f.reason)}]</p>`;
  }
}

// ---- The page -----------------------------------------------------------------------------

function head(title: string, extra: string, ctx: Pick<PageContext, 'assets'>, lang = 'en'): string {
  const assets = ctx.assets === 'dev'
    ? '<script type="module" src="/reader/main.ts"></script>'
    : '<link rel="stylesheet" href="/reader/reader.css"><script type="module" src="/reader/reader.js"></script>';
  // The reading face first: the page is mostly Newsreader.
  const fonts = '<link rel="preload" href="/fonts/Newsreader-Variable.woff2" as="font" type="font/woff2" crossorigin>';
  return `<!doctype html>\n<html lang="${e(lang)}"><head><meta charset="utf-8"><meta name="viewport" content="width=device-width, initial-scale=1">`
    + `<meta name="color-scheme" content="light dark"><title>${e(title)}</title>${extra}${fonts}${assets}</head>`;
}

export function renderPage(snap: Snapshot, page: PageContext): string {
  const lang = snap.lang ?? 'en';
  const ctx = { ...page, lang };
  const st = stylerOf(snap.layout);
  const w = pieceTerms(lang);
  const url = pageUrl(ctx.appUrl, ctx.id, ctx.slug);
  const image = snap.image ? `${ctx.appUrl}${fileUrl(ctx.id, ctx.version, snap.image)}` : '';
  const meta = [
    snap.description ? `<meta name="description" content="${e(snap.description)}">` : '',
    `<link rel="canonical" href="${e(url)}">`,
    ctx.audience === 'public' ? '' : '<meta name="robots" content="noindex">',
    '<meta property="og:type" content="article">',
    `<meta property="og:title" content="${e(snap.title)}">`,
    snap.description ? `<meta property="og:description" content="${e(snap.description)}">` : '',
    `<meta property="og:url" content="${e(url)}">`,
    image ? `<meta property="og:image" content="${e(image)}">` : '',
    `<meta name="twitter:card" content="${image ? 'summary_large_image' : 'summary'}">`,
  ].join('');

  let figures = 0;
  const sections = snap.sections.map((s) => {
    const body = s.blocks.map((b) => {
      const fig = b.figure ? figure(b.figure, ++figures, ctx, st, placedOf(snap.layout, b.display)) : '';
      const text = b.blocks.length
        ? `<div class="block${b.readOut ? ' block--readout' : ''}">${b.readOut ? `<p class="block__readout">${e(w.readOut)}</p>` : ''}${blocks(b.blocks, citeOf(b), st)}</div>`
        : '';
      // Lot 37: a block with a figure starts below the one before, and the text after a figure
      // on a side runs beside it until the next figure or the section's end.
      return `<div class="piece__block${fig ? ' piece__block--figure' : ''}">${fig}${text}</div>`;
    }).join('');
    // Lot 36: a hidden heading leaves the section without one.
    return `<section class="piece__section">${s.heading ? `<h2${st('h1')}>${e(s.heading)}</h2>` : ''}${body}</section>`;
  }).join('');
  // Lot 36: the front matter, under the title.
  const fr = snap.front;
  // Lot 37: the authors with the marks of their affiliations, each in its own text type; a
  // snapshot from before lot 37 has no style for them, and falls back on lot 36's.
  const has = (k: TextKind) => Boolean(snap.layout?.styles[k]);
  const sty = (k: TextKind, old: TextKind) => st(has(k) ? k : old);
  const byline = fr ? bylineOf(typeof fr.authors === 'string' ? (fr.authors ? [{ name: fr.authors }] : []) : fr.authors) : null;
  const sup = (m: string) => (m ? `<sup>${e(m)}</sup>` : '');
  const names = byline?.names.length
    ? `<p class="reader__authors"${sty('authors', 'body')}>${byline.names.map((n, i) => `${i === 0 ? '' : i === byline.names.length - 1 ? ` ${e(w.and)} ` : ', '}<span class="reader__author">${e(n.name)}${sup(n.mark)}</span>`).join('')}</p>`
      + byline.affiliations.map((a) => `<p class="reader__affiliation"${sty('affiliation', 'body')}>${sup(a.mark)}${a.mark ? ' ' : ''}${e(a.text)}</p>`).join('')
    : '';
  const front = fr
    ? `${fr.subtitle ? `<p class="reader__subtitle"${sty('subtitle', 'h2')}>${e(fr.subtitle)}</p>` : ''}${names}`
    : '';
  const abstractSt: Styler = (k) => st(k === 'body' && has('abstract') ? 'abstract' : k);
  const abstract = fr?.abstract.length
    ? `<section class="piece__abstract"><h2${st('h1')}>${e(w.abstract)}</h2>${blocks(fr.abstract, '', abstractSt)}</section>`
    : '';

  const notes = snap.notes.length
    ? `<section class="piece__end"><h2${st('h1')}>${e(w.notes)}</h2><ol class="notes">${snap.notes.map((n, i) => `<li id="note-${i + 1}"${st('note')}>${line(n)} <a href="#call-${i + 1}" class="note-back" aria-label="${e(w.backToText)}">↩</a></li>`).join('')}</ol></section>`
    : '';
  const refs = snap.references.length
    ? `<section class="piece__end"><h2${st('h1')}>${e(w.references)}</h2><ul class="piece__refs">${snap.references.map((r) => `<li${st('references')}>${line(r)}</li>`).join('')}</ul></section>`
    : '';
  const annex = snap.annex.entries.length
    ? `<section class="piece__end"><h2${st('h1')}>${e(snap.annex.title)}</h2><ul class="piece__refs">${snap.annex.entries.map((a) => `<li${st('references')}>${line(a.entry)} ${e(a.where)}</li>`).join('')}</ul></section>`
    : '';
  const updated = ctx.updatedAt.slice(0, 10) !== ctx.publishedAt.slice(0, 10) ? ` · ${w.updated} ${dayOf(ctx.updatedAt, lang)}` : '';

  return `${head(snap.title, meta, ctx, lang)}<body class="reader-page"><main class="reader"><article class="piece piece--published${snap.layout ? ' piece--styled' : ''}">`
    + `<header class="reader__head"><h1 class="piece__title"${st('title')}>${e(snap.title)}</h1>${front}`
    + `<p class="reader__meta">${ctx.author ? `${e(w.by)} ${e(ctx.author)} · ` : ''}${readingMinutes(snap.words)} ${e(w.minRead)} · ${e(w.published)} ${dayOf(ctx.publishedAt, lang)}${e(updated)}</p></header>`
    + `${abstract}${sections}${notes}${refs}${annex}</article>`
    + `<footer class="reader__foot">${e(w.publishedWith)} <a href="${e(ctx.appUrl)}/">paperclip</a>. `
    + `<a class="reader__report" href="${e(ctx.appUrl)}/report/${e(ctx.id)}" rel="nofollow">${e(REPORT[lang === 'fr' ? 'fr' : 'en'])}</a></footer></main></body></html>\n`;
}

/** Every page links to the app's form for reporting it to the operator (lot 7). */
const REPORT = { en: 'Report this page', fr: 'Signaler cette page' };

const SIGN_IN = {
  en: { title: 'Sign in to read this piece', text: 'Its author shared it with their friends on paperclip.', link: 'Sign in', after: 'to read it, if you are one of them.' },
  fr: { title: 'Connectez-vous pour lire ce texte', text: 'Son auteur l’a partagé avec ses amis sur paperclip.', link: 'Connectez-vous', after: 'pour le lire, si vous en faites partie.' },
};

/**
 * A piece shared with friends, opened by someone not signed in (lot 5): sign in, then come
 * back. In the piece's language when it is French (lot 6).
 */
export function renderSignIn(path: string, ctx: Pick<PageContext, 'assets' | 'appUrl'>, lang?: string): string {
  const back = `${ctx.appUrl}/signin?next=${encodeURIComponent(path)}`;
  const w = SIGN_IN[lang === 'fr' ? 'fr' : 'en'];
  return `${head(w.title, '<meta name="robots" content="noindex">', ctx, lang === 'fr' ? 'fr' : 'en')}<body class="reader-page"><main class="reader"><article class="piece piece--published">`
    + `<h1 class="piece__title">${e(w.title)}</h1><p>${e(w.text)} `
    + `<a href="${e(back)}">${e(w.link)}</a> ${e(w.after)}</p></article>`
    + `<footer class="reader__foot"><a href="${e(ctx.appUrl)}/">paperclip</a></footer></main></body></html>\n`;
}

const NOT_THERE = {
  none: ['Nothing here', 'No piece is published at this address. Check the link you were given.'],
  unpublished: ['This piece was unpublished', 'Its author took it down. The address will not show it again unless they publish it again.'],
  removed: ['This page was removed', 'The operator of this server removed it after a report.'],
} as const;

/** The page of an address that has nothing (404), or no longer has anything (410). */
export function renderNotThere(why: keyof typeof NOT_THERE, ctx: Pick<PageContext, 'assets' | 'appUrl'>): string {
  const [title, text] = NOT_THERE[why];
  return `${head(title, '<meta name="robots" content="noindex">', ctx)}<body class="reader-page"><main class="reader"><article class="piece piece--published">`
    + `<h1 class="piece__title">${e(title)}</h1><p>${e(text)}</p></article>`
    + `<footer class="reader__foot"><a href="${e(ctx.appUrl)}/">paperclip</a></footer></main></body></html>\n`;
}
