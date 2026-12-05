// The front matter under the title (lots 36 and 37): the subtitle, the authors with the marks
// of their affiliations and the affiliations, each in its own text type, and the abstract in
// the abstract's. Write mode and the paged preview show it the same.

import { useContext, type ReactNode } from 'react';
import type { Layout } from '@paperclip/core/layout';
import type { MdBlock } from '@paperclip/core/markdown';
import { bylineOf, type Author } from '@paperclip/core/writing';
import { DocLayoutContext, docProps } from './doc-style.tsx';
import { MarkdownBlocks } from './Markdown.tsx';

export function Byline({ subtitle, authors, and }: { subtitle: string; authors: readonly Author[]; and: string }) {
  const layout = useContext(DocLayoutContext);
  const b = bylineOf(authors);
  const sup = (m: string) => (m ? <sup>{m}</sup> : null);
  return (
    <>
      {subtitle && <p className="piece__subtitle" {...docProps(layout, 'subtitle')}>{subtitle}</p>}
      {b.names.length > 0 && (
        <p className="piece__authors" {...docProps(layout, 'authors')}>
          {b.names.map((n, i) => (
            <span key={i}>
              {i === 0 ? '' : i === b.names.length - 1 ? ` ${and} ` : ', '}
              <span className="piece__author">{n.name}{sup(n.mark)}</span>
            </span>
          ))}
        </p>
      )}
      {b.affiliations.map((a) => (
        <p key={a.text} className="piece__affiliation" {...docProps(layout, 'affiliation')}>{sup(a.mark)}{a.mark ? ' ' : ''}{a.text}</p>
      ))}
    </>
  );
}

/** The abstract: its heading (a Heading 1's look) and its text in the abstract's style. */
export function Abstract({ blocks, heading, title }: { blocks: readonly MdBlock[]; heading: (props: ReturnType<typeof docProps>) => ReactNode; title: string }) {
  const layout = useContext(DocLayoutContext);
  // Its paragraphs read the body's style: the abstract's takes its place inside it.
  const inner: Layout | null = layout ? { ...layout, styles: { ...layout.styles, body: layout.styles.abstract } } : null;
  return (
    <section className="piece__abstract" aria-label={title}>
      {heading(docProps(layout, 'h1'))}
      <DocLayoutContext.Provider value={inner}>
        <MarkdownBlocks blocks={blocks} />
      </DocLayoutContext.Provider>
    </section>
  );
}
