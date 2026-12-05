// The paged preview (lot 28), which took over from lot 4's print view: the piece cut into the
// pages of the project's paper, with its styles (lot 26), its notes at the foot of their page
// (lot 27), a title page, the table of contents with its page numbers, the header, footer
// and page numbers. The PDF is these same pages, printed: what the preview shows is the PDF.
//
// The piece is drawn once, hidden, by React, then handed to Paged.js (paged.ts), which makes
// the pages; the header, footer and numbers are added to them after.

import { useContext, useEffect, useMemo, useRef, useState, type CSSProperties } from 'react';
import { createPortal } from 'react-dom';
import { Printer, X } from 'lucide-react';
import { fontOf } from '@paperclip/core/fonts';
import { figureCss, figureDisplay, layoutFonts, layoutOf, type Layout } from '@paperclip/core/layout';
import { inlineText } from '@paperclip/core/markdown';
import { annexOf, pieceTerms, sectionHeading, type Piece } from '@paperclip/core/writing';
import { Button, Spinner } from '../components/ui.tsx';
import { t, tn } from '../lib/i18n.ts';
import { DocLayoutContext, docProps, reactStyle, useDocProps } from './doc-style.tsx';
import type { Figure } from './export.ts';
import { MarkdownBlocks, MarkdownLine, NotesInlineContext } from './Markdown.tsx';
import { decoratePages, loadPaged, pageCss } from './paged.ts';

type Props = { piece: Piece; title: string; figures: ReadonlyMap<string, Figure>; print: boolean; onClose: () => void };

/** Whether the pages are being made, how many there are, or why not. */
type State = { working: true } | { pages: number } | { error: string };

export function PreviewPiece({ piece, title, figures, print, onClose }: Props) {
  const layout = useMemo(() => layoutOf(piece.writing), [piece.writing]);
  const source = useRef<HTMLDivElement>(null);
  const pages = useRef<HTMLDivElement>(null);
  const close = useRef<HTMLButtonElement>(null);
  const [state, setState] = useState<State>({ working: true });
  // Lot 36: the pages are made again when the piece changes: printed once, and kept in place.
  const printed = useRef(false);
  const scrolled = useRef(0);
  // Pictures as object URLs, made here and freed when the preview goes (an effect, so a
  // remount makes them again rather than keeping freed ones).
  const [urls, setUrls] = useState<Map<string, string> | null>(null);
  useEffect(() => {
    const m = new Map<string, string>();
    for (const [id, f] of figures) {
      if (f.kind === 'picture') m.set(id, URL.createObjectURL(new Blob([f.bytes as Uint8Array<ArrayBuffer>], { type: f.type === 'jpg' ? 'image/jpeg' : `image/${f.type}` })));
    }
    setUrls(m);
    return () => { for (const u of m.values()) URL.revokeObjectURL(u); };
  }, [figures]);

  // While the preview is open: the app behind is inert, the theme light (paper is printed with
  // the light theme's ink, as the pages show), and Escape closes it. Set up once: the page
  // behind re-rendering (a live edit) must not move the focus or the theme.
  const closing = useRef(onClose);
  closing.current = onClose;
  useEffect(() => {
    const app = document.getElementById('root');
    const html = document.documentElement;
    const theme = html.getAttribute('data-theme');
    html.setAttribute('data-theme', 'light');
    if (app) app.inert = true;
    close.current?.focus();
    const onKey = (e: KeyboardEvent) => { if (e.key === 'Escape') closing.current(); };
    document.addEventListener('keydown', onKey);
    return () => {
      if (theme == null) html.removeAttribute('data-theme'); else html.setAttribute('data-theme', theme);
      if (app) app.inert = false;
      document.removeEventListener('keydown', onKey);
    };
  }, []);

  useEffect(() => {
    if (!urls) return;
    let cancelled = false;
    let destroy: (() => void) | null = null;
    (async () => {
      try {
        setState((s) => ('pages' in s ? { working: true } : s));
        const { Previewer } = await loadPaged();
        // Pages are measured in the fonts and with the pictures they print with.
        await Promise.all(layoutFonts(layout).flatMap((id) => ['400', '700'].flatMap((w) => ['', 'italic '].map((s) => document.fonts.load(`${s}${w} 12pt "${fontOf(id).family}"`).catch(() => [])))));
        const imgs = [...(source.current?.querySelectorAll('img') ?? [])];
        await Promise.all(imgs.map((img) => img.decode().catch(() => undefined)));
        if (cancelled || !source.current || !pages.current) return;
        const content = document.createElement('template');
        content.innerHTML = source.current.innerHTML;
        const previewer = new Previewer();
        await previewer.preview(content.content, [{ [`${location.origin}/paged-page.css`]: pageCss(layout) }], pages.current);
        destroy = () => (previewer as unknown as { polisher: { destroy(): void } }).polisher.destroy();
        if (cancelled) { destroy(); return; }
        const n = decoratePages(pages.current, layout, title, (kind) => (docProps(layout, kind).style ?? {}) as Partial<CSSStyleDeclaration>);
        setState({ pages: n });
        if (pages.current) pages.current.scrollTop = scrolled.current;
        if (print && !printed.current) { printed.current = true; window.print(); }
      } catch (e) {
        if (!cancelled) setState({ error: e instanceof Error ? e.message : String(e) });
      }
    })();
    return () => {
      cancelled = true;
      if (pages.current) scrolled.current = pages.current.scrollTop;
      destroy?.();
      pages.current?.replaceChildren();
    };
  }, [urls]); // eslint-disable-line react-hooks/exhaustive-deps

  const m = layout.page.margins;
  const margins = { '--pm-top': `${m.top}mm`, '--pm-right': `${m.right}mm`, '--pm-bottom': `${m.bottom}mm`, '--pm-left': `${m.left}mm` } as CSSProperties;
  return createPortal(
    <div className="preview" role="dialog" aria-modal="true" aria-label={t('Preview of the pages')}>
      <div className="preview__bar">
        <strong>{t('Preview')}</strong>
        <span className="muted" role="status">
          {'working' in state ? <><Spinner label={t('Making the pages')} /> {t('Making the pages…')}</>
            : 'pages' in state ? tn(state.pages, '{n} page, as the PDF prints it', '{n} pages, as the PDF prints them') : ''}
        </span>
        <span className="grow" />
        <Button variant="primary" disabled={!('pages' in state)} onClick={() => window.print()}><Printer size={16} /> {t('Print or save as PDF')}</Button>
        <button ref={close} type="button" className="icon-btn" aria-label={t('Close the preview')} title={t('Close the preview')} onClick={onClose}><X size={18} /></button>
      </div>
      {'error' in state && <p className="form-error preview__error" role="alert">{t('The pages could not be made: {reason}', { reason: state.error })}</p>}
      <div ref={pages} className="preview__pages" style={margins} />
      <div ref={source} className="preview__source" aria-hidden="true">
        <DocLayoutContext.Provider value={layout}>
          <NotesInlineContext.Provider value={piece.notes}>
            {urls && <PagedSource piece={piece} title={title} figures={figures} urls={urls} layout={layout} />}
          </NotesInlineContext.Provider>
        </DocLayoutContext.Provider>
      </div>
    </div>,
    document.body,
  );
}

/** The piece as the pages read it: title page, contents, sections, references; notes in place. */
function PagedSource({ piece, title, figures, urls, layout }: { piece: Piece; title: string; figures: ReadonlyMap<string, Figure>; urls: Map<string, string>; layout: Layout }) {
  const notes = useContext(NotesInlineContext) ?? [];
  const terms = pieceTerms(piece.writing.language);
  const page = layout.page;
  const annex = annexOf(piece);
  const sections = piece.sections.filter((s) => s.blocks.length);
  // Lot 36: a section with a hidden heading has no line of its own in the contents.
  const contents = sections.flatMap((s) => [
    ...(s.hidden ? [] : [{ id: `ph-s-${s.topic.id}`, level: 1, text: sectionHeading(piece, s) }]),
    ...s.blocks.flatMap((b) => b.blocks.flatMap((x, i) => (x.t === 'h' && x.level <= page.contents.depth ? [{ id: `ph-${b.capsule.id}-${i}`, level: x.level, text: inlineText(x.c) }] : []))),
  ]).filter((c) => c.level <= page.contents.depth);
  // Lot 36: the front matter's subtitle and authors go with the title, on the title page when there is one.
  const front = piece.front;
  const heading = (
    <>
      <h1 className="piece__title" {...docProps(layout, 'title')}>{title}</h1>
      {front.subtitle && <p className="piece__subtitle" {...docProps(layout, 'h2')}>{front.subtitle}</p>}
      {front.authors && <p className="piece__authors" {...docProps(layout, 'body')}>{front.authors}</p>}
    </>
  );
  return (
    <article className="paged-piece piece--styled" lang={piece.writing.language}>
      {page.titlePage && <section className="paged-title-page">{heading}</section>}
      {page.contents.show && (
        <nav className="paged-contents" aria-label={page.contents.title || terms.contents}>
          {!page.titlePage && heading}
          <p {...docProps(layout, 'h1')}>{page.contents.title || terms.contents}</p>
          <ol className="paged-toc">
            {contents.map((c) => (
              <li key={c.id} className={`paged-toc__item paged-toc__item--${c.level}`} {...docProps(layout, 'body')}>
                <a href={`#${c.id}`}>{c.text}</a><span className="paged-toc__page" data-paged-target={c.id} />
              </li>
            ))}
          </ol>
        </nav>
      )}
      {!page.titlePage && !page.contents.show && heading}
      {front.abstract.length > 0 && (
        <section className="piece__abstract">
          <p {...docProps(layout, 'h1')}>{terms.abstract}</p>
          <MarkdownBlocks blocks={front.abstract} />
        </section>
      )}
      {sections.map((s) => (
        <section key={s.topic.id} className={`piece__section${s.newPage ? ' paged-break' : ''}${s.hidden ? ' piece__section--hidden' : ''}`}>
          {!s.hidden && <h2 id={`ph-s-${s.topic.id}`} {...docProps(layout, 'h1')}>{sectionHeading(piece, s)}</h2>}
          {s.blocks.map((b) => {
            const f = figures.get(b.capsule.id);
            const after = !b.cite ? null : 'note' in b.cite
              ? <span className="paged-note" {...docProps(layout, 'note')}><MarkdownLine text={notes[b.cite.note - 1] ?? ''} /></span>
              : <span className="block__mark"> <MarkdownLine text={b.cite.mark} /></span>;
            return (
              <div key={b.capsule.id} className={`print-block${b.capsule.display?.breakBefore ? ' paged-break' : ''}${f && b.capsule.display?.keep ? ' paged-keep' : ''}`}>
                {f && <PagedFigure figure={f} url={urls.get(b.capsule.id)} shown={figureDisplay(layout, b.capsule.display)} />}
                {b.blocks.length > 0 && (
                  <div className="block__text block__text--read">
                    {piece.mode.script && b.readOut && <p className="block__readout">{terms.readOut}</p>}
                    <MarkdownBlocks blocks={b.blocks} after={after} idPrefix={`ph-${b.capsule.id}`} />
                  </div>
                )}
              </div>
            );
          })}
        </section>
      ))}
      {piece.references.length > 0 && (
        <section className="piece__end">
          <h2 {...docProps(layout, 'h1')}>{terms.references}</h2>
          <ul className="piece__refs">{piece.references.map((r, i) => <li key={i} {...docProps(layout, 'references')}><MarkdownLine text={r} /></li>)}</ul>
        </section>
      )}
      {annex.entries.length > 0 && (
        <section className="piece__end">
          <h2 {...docProps(layout, 'h1')}>{annex.title}</h2>
          <ul className="piece__refs">{annex.entries.map((e, i) => <li key={i} {...docProps(layout, 'references')}><MarkdownLine text={e.entry} /> {e.where}</li>)}</ul>
        </section>
      )}
    </article>
  );
}

/** A figure on the pages, where the layout and its capsule put it (lot 34): its width, side, border and caption. */
function PagedFigure({ figure: f, url, shown }: { figure: Figure; url: string | undefined; shown: ReturnType<typeof figureDisplay> }) {
  const captionStyle = useDocProps('caption');
  const caption = f.kind !== 'missing' && f.caption ? <figcaption className="block__caption" {...captionStyle}><MarkdownLine text={f.caption} /></figcaption> : null;
  const frame = { className: `block__figure${shown.border ? ' block__figure--border' : ''}`, style: reactStyle(figureCss(shown)) };
  const above = shown.caption === 'above' ? caption : null;
  const below = shown.caption === 'above' ? null : caption;
  switch (f.kind) {
    case 'picture':
    case 'link':
      return <figure {...frame}>{above}<img src={f.kind === 'link' ? f.href : url} alt={f.alt} />{below}</figure>;
    case 'table':
      return (
        <figure {...frame}>
          {above}
          {f.title && <p className="chart__title">{f.title}</p>}
          <table className="print-table">
            <thead><tr>{f.columns.map((c, i) => <th key={i}>{c}</th>)}</tr></thead>
            <tbody>{f.rows.map((r, i) => <tr key={i}>{r.map((v, j) => <td key={j}>{v}</td>)}</tr>)}</tbody>
          </table>
          {below}
        </figure>
      );
    case 'number':
      return (
        <figure {...frame}>
          {above}
          {f.title && <p className="chart__title">{f.title}</p>}
          <p><strong className="print-number">{f.value}</strong> {f.label}</p>
          {below}
        </figure>
      );
    case 'missing':
      return <p className="block__empty">[{f.alt}: {f.reason}]</p>;
  }
}
