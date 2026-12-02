// The written text as people read it (lot 4), rendered from core's Markdown tree. There is
// no HTML to inject: each node is a React element, and links are http(s) or mailto only.

import type { ReactNode } from 'react';
import { parseMarkdown, type Inline, type MdBlock } from '@paperclip/core/markdown';

export function InlineNodes({ nodes }: { nodes: readonly Inline[] }) {
  return <>{nodes.map((n, i) => inline(n, i))}</>;
}

function inline(n: Inline, key: number): ReactNode {
  switch (n.t) {
    case 'text': return n.v;
    case 'br': return <br key={key} />;
    case 'em': return <em key={key}><InlineNodes nodes={n.c} /></em>;
    case 'strong': return <strong key={key}><InlineNodes nodes={n.c} /></strong>;
    case 'link': return <a key={key} href={n.href} target="_blank" rel="noopener noreferrer nofollow"><InlineNodes nodes={n.c} /></a>;
  }
}

/** Blocks of Markdown; `after` goes at the end of the last paragraph (a citation). */
export function MarkdownBlocks({ blocks, after }: { blocks: readonly MdBlock[]; after?: ReactNode }) {
  return (
    <>
      {blocks.map((b, i) => {
        const tail = i === blocks.length - 1 ? after : null;
        switch (b.t) {
          case 'p': return <p key={i}><InlineNodes nodes={b.c} />{tail}</p>;
          case 'h': return <h4 key={i}><InlineNodes nodes={b.c} />{tail}</h4>;
          case 'quote': return <blockquote key={i}><p><InlineNodes nodes={b.c} />{tail}</p></blockquote>;
          case 'list': {
            const items = b.items.map((it, j) => <li key={j}><InlineNodes nodes={it} />{j === b.items.length - 1 ? tail : null}</li>);
            return b.ordered ? <ol key={i}>{items}</ol> : <ul key={i}>{items}</ul>;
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
