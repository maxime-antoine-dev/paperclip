// The written text as people read it (lot 4), rendered from core's Markdown tree. There is
// no HTML to inject: each node is a React element, and links are http(s) or mailto only.

import { createContext, useContext, type ReactNode } from 'react';
import { parseMarkdown, type Inline, type MdBlock } from '@paperclip/core/markdown';
import { DocLayoutContext, docProps } from './doc-style.tsx';

/**
 * The piece's notes, for the paged preview (lot 28): a note's number becomes the note itself,
 * which Paged.js floats to the foot of its page and numbers in the same order.
 */
export const NotesInlineContext = createContext<readonly string[] | null>(null);

export function InlineNodes({ nodes }: { nodes: readonly Inline[] }) {
  const notes = useContext(NotesInlineContext);
  const layout = useContext(DocLayoutContext);
  return <>{nodes.map((n, i) => (n.t === 'ref' && notes
    ? <span key={i} className="paged-note" {...docProps(layout, 'note')}><MarkdownLine text={notes[n.n - 1] ?? ''} /></span>
    : inline(n, i)))}</>;
}

function inline(n: Inline, key: number): ReactNode {
  switch (n.t) {
    case 'text': return n.v;
    case 'br': return <br key={key} />;
    case 'em': return <em key={key}><InlineNodes nodes={n.c} /></em>;
    case 'strong': return <strong key={key}><InlineNodes nodes={n.c} /></strong>;
    case 'link': return <a key={key} href={n.href} target="_blank" rel="noopener noreferrer nofollow"><InlineNodes nodes={n.c} /></a>;
    // Lot 27: a note's number where an assembled piece put it, and a note in a text read alone.
    case 'ref': return <sup key={key} className="block__note">{n.n}</sup>;
    case 'note': return <span key={key} className="block__inline-note">[<InlineNodes nodes={n.c} />]</span>;
  }
}

/**
 * Blocks of Markdown; `after` goes at the end of the last paragraph (a citation). Under a
 * document layout (lot 26), each takes its kind of text's style.
 */
export function MarkdownBlocks({ blocks, after, idPrefix }: { blocks: readonly MdBlock[]; after?: ReactNode; /** Ids for the headings, `<prefix>-<index>`: the contents link to them (lot 28). */ idPrefix?: string }) {
  const layout = useContext(DocLayoutContext);
  return (
    <>
      {blocks.map((b, i) => {
        const tail = i === blocks.length - 1 ? after : null;
        switch (b.t) {
          case 'p': return <p key={i} {...docProps(layout, 'body')}><InlineNodes nodes={b.c} />{tail}</p>;
          case 'h': return b.level === 2
            ? <h3 key={i} id={idPrefix && `${idPrefix}-${i}`} {...docProps(layout, 'h2')}><InlineNodes nodes={b.c} />{tail}</h3>
            : <h4 key={i} id={idPrefix && `${idPrefix}-${i}`} {...docProps(layout, 'h3')}><InlineNodes nodes={b.c} />{tail}</h4>;
          case 'quote': return <blockquote key={i} {...docProps(layout, 'quote')}><p><InlineNodes nodes={b.c} />{tail}</p></blockquote>;
          case 'list': {
            const items = b.items.map((it, j) => <li key={j}><InlineNodes nodes={it} />{j === b.items.length - 1 ? tail : null}</li>);
            return b.ordered ? <ol key={i} {...docProps(layout, 'list')}>{items}</ol> : <ul key={i} {...docProps(layout, 'list')}>{items}</ul>;
          }
        }
      })}
    </>
  );
}

/** One line of Markdown (a note, a reference), without a paragraph around it. */
export function MarkdownLine({ text }: { text: string }) {
  const [first] = parseMarkdown(text);
  return first && first.t !== 'list' ? <InlineNodes nodes={first.c} /> : <>{text}</>;
}
