// The piece laid out for paper (lot 4): the browser prints it, and its print dialog saves a
// PDF. It is rendered outside the app, which print styles hide, in the light theme. Notes
// come at the end (browsers do not place notes at the foot of a printed page).

import { useEffect, useMemo, useRef } from 'react';
import { createPortal } from 'react-dom';
import { annexOf, pieceTerms, sectionHeading, type Piece } from '@paperclip/core/writing';
import type { Figure } from './export.ts';
import { layoutOf } from '@paperclip/core/layout';
import { DocLayoutContext, docProps, useDocProps } from './doc-style.tsx';
import { MarkdownBlocks, MarkdownLine } from './Markdown.tsx';

type Props = { piece: Piece; title: string; figures: ReadonlyMap<string, Figure>; onDone: () => void };

export function PrintPiece({ piece, title, figures, onDone }: Props) {
  const root = useRef<HTMLDivElement>(null);
  // Pictures as object URLs, freed when the print view goes.
  const urls = useMemo(() => {
    const m = new Map<string, string>();
    for (const [id, f] of figures) {
      if (f.kind === 'picture') m.set(id, URL.createObjectURL(new Blob([f.bytes as Uint8Array<ArrayBuffer>], { type: f.type === 'jpg' ? 'image/jpeg' : `image/${f.type}` })));
    }
    return m;
  }, [figures]);
  useEffect(() => () => { for (const u of urls.values()) URL.revokeObjectURL(u); }, [urls]);

  useEffect(() => {
    let cancelled = false;
    const html = document.documentElement;
    const theme = html.getAttribute('data-theme');
    const restore = () => { if (theme == null) html.removeAttribute('data-theme'); else html.setAttribute('data-theme', theme); };
    const done = () => { restore(); onDone(); };
    html.setAttribute('data-theme', 'light');
    (async () => {
      // Every picture is decoded before printing, or the page prints with holes.
      const imgs = [...(root.current?.querySelectorAll('img') ?? [])];
      await Promise.all(imgs.map((img) => img.decode().catch(() => undefined)));
      if (cancelled) return;
      window.addEventListener('afterprint', done, { once: true });
      window.print();
    })();
    return () => {
      cancelled = true;
      window.removeEventListener('afterprint', done);
      restore();
    };
  }, []); // eslint-disable-line react-hooks/exhaustive-deps

  const annex = annexOf(piece);
  // The document's styles (lot 26), as Write mode shows them.
  const layout = layoutOf(piece.writing);
  return createPortal(
    <div ref={root} className="print-root">
      <DocLayoutContext.Provider value={layout}>
      <article className="piece piece--print piece--styled" lang={piece.writing.language}>
        <h1 className="piece__title" {...docProps(layout, 'title')}>{title}</h1>
        {piece.sections.filter((s) => s.blocks.length).map((s) => (
          <section key={s.topic.id} className="piece__section">
            <h2 {...docProps(layout, 'h1')}>{sectionHeading(piece, s)}</h2>
            {s.blocks.map((b) => {
              const f = figures.get(b.capsule.id);
              const after = !b.cite ? null : 'note' in b.cite
                ? <sup className="block__note">{b.cite.note}</sup>
                : <span className="block__mark"> <MarkdownLine text={b.cite.mark} /></span>;
              return (
                <div key={b.capsule.id} className="print-block">
                  {f && <PrintFigure figure={f} url={urls.get(b.capsule.id)} />}
                  {b.blocks.length > 0 && (
                    <div className={`block__text block__text--read${piece.mode.script && b.readOut ? ' block__text--readout' : ''}`}>
                      {piece.mode.script && b.readOut && <p className="block__readout">{pieceTerms(piece.writing.language).readOut}</p>}
                      <MarkdownBlocks blocks={b.blocks} after={after} />
                    </div>
                  )}
                </div>
              );
            })}
          </section>
        ))}
        {piece.notes.length > 0 && (
          <section className="piece__end">
            <h2 {...docProps(layout, 'h1')}>{pieceTerms(piece.writing.language).notes}</h2>
            <ol>{piece.notes.map((n, i) => <li key={i} {...docProps(layout, 'note')}><MarkdownLine text={n} /></li>)}</ol>
          </section>
        )}
        {piece.references.length > 0 && (
          <section className="piece__end">
            <h2 {...docProps(layout, 'h1')}>{pieceTerms(piece.writing.language).references}</h2>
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
      </DocLayoutContext.Provider>
    </div>,
    document.body,
  );
}

function PrintFigure({ figure: f, url }: { figure: Figure; url: string | undefined }) {
  const captionStyle = useDocProps('caption');
  switch (f.kind) {
    case 'picture':
    case 'link':
      return (
        <figure className="block__figure">
          <img src={f.kind === 'link' ? f.href : url} alt={f.alt} />
          {f.caption && <figcaption className="block__caption" {...captionStyle}><MarkdownLine text={f.caption} /></figcaption>}
        </figure>
      );
    case 'table':
      return (
        <figure className="block__figure">
          {f.title && <p className="chart__title">{f.title}</p>}
          <table className="print-table">
            <thead><tr>{f.columns.map((c, i) => <th key={i}>{c}</th>)}</tr></thead>
            <tbody>{f.rows.map((r, i) => <tr key={i}>{r.map((v, j) => <td key={j}>{v}</td>)}</tr>)}</tbody>
          </table>
          {f.caption && <figcaption className="block__caption" {...captionStyle}><MarkdownLine text={f.caption} /></figcaption>}
        </figure>
      );
    case 'number':
      return (
        <figure className="block__figure">
          {f.title && <p className="chart__title">{f.title}</p>}
          <p><strong className="print-number">{f.value}</strong> {f.label}</p>
          {f.caption && <figcaption className="block__caption" {...captionStyle}><MarkdownLine text={f.caption} /></figcaption>}
        </figure>
      );
    case 'missing':
      return <p className="block__empty">[{f.alt}: {f.reason}]</p>;
  }
}
