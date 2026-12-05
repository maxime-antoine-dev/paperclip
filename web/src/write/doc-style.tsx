// The document's styles (lot 26) on screen: Write mode, the print view and the preview read
// the project's layout from this context, and each kind of text takes its style as inline
// CSS (the app's Content-Security-Policy allows style attributes, not style sheets made at
// run time). Without a layout (a published piece from before lot 26), text keeps the
// stylesheets' look.

import { createContext, useContext, type CSSProperties } from 'react';
import { styleCss, type Layout, type TextKind } from '@paperclip/core/layout';

export const DocLayoutContext = createContext<Layout | null>(null);

/** The props that give an element a kind of text's style; `data-colored` lets a dark screen keep its ink. */
export type DocProps = { style?: CSSProperties; 'data-colored'?: '' };

const camel = (k: string) => k.replace(/-([a-z])/g, (_, c: string) => c.toUpperCase());

export function docProps(layout: Layout | null, kind: TextKind, extra?: CSSProperties): DocProps {
  // A published sheet from before a text type was added (lot 37) has no style for it.
  if (!layout?.styles[kind]) return extra ? { style: extra } : {};
  const css = styleCss(layout.styles[kind], kind);
  const style = Object.fromEntries(Object.entries(css).map(([k, v]) => [camel(k), v])) as CSSProperties;
  return { style: { ...style, ...extra }, ...(layout.styles[kind].color ? { 'data-colored': '' as const } : {}) };
}

/** CSS declarations (property names as in CSS) as a React style: a figure's frame (lots 34 and 36). */
export const reactStyle = (css: Readonly<Record<string, string>>): CSSProperties =>
  Object.fromEntries(Object.entries(css).map(([k, v]) => [camel(k), v])) as CSSProperties;

export const useDocProps = (kind: TextKind, extra?: CSSProperties): DocProps => docProps(useContext(DocLayoutContext), kind, extra);
