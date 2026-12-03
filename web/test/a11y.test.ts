// Guards for the accessibility pass (lot 13): the classes of bug it fixed do not come back.
// The code is read with the TypeScript parser, like the French test:
// - a button or link whose only content is an icon has a name (`aria-label`);
// - words hidden on a phone inside a button or link use `visually-hidden-sm`, which keeps them
//   for screen readers, not `hide-sm`, which takes them away and leaves the control nameless;
// - a radio drawn as a button says it is picked with `aria-checked`, never `aria-pressed`.

import fs from 'node:fs';
import path from 'node:path';
import ts from 'typescript';
import { describe, expect, it } from 'vitest';

const SRC = path.resolve(import.meta.dirname, '../src');

/** Elements that are a button or a link once drawn. */
const CONTROLS = new Set(['button', 'a', 'Button', 'Link', 'NavLink']);
/** Components drawing an icon, besides lucide's. */
const ICONS = new Set(['KindIcon', 'StatusIcon', 'Spinner', 'Logo']);

type Found = { file: string; line: number; what: string };

function files(dir: string): string[] {
  return fs.readdirSync(dir, { withFileTypes: true }).flatMap((d) => {
    const p = path.join(dir, d.name);
    if (d.isDirectory()) return files(p);
    return d.name.endsWith('.tsx') ? [p] : [];
  });
}

/** What one file breaks, read from its text. */
function scanText(file: string, text: string) {
  const nameless: Found[] = [];
  const hidden: Found[] = [];
  const pressedRadios: Found[] = [];
  const src = ts.createSourceFile(file, text, ts.ScriptTarget.Latest, true, ts.ScriptKind.TSX);
  const at = (node: ts.Node, what: string): Found => ({ file, line: src.getLineAndCharacterOfPosition(node.getStart(src)).line + 1, what });
  const icons = new Set(ICONS);
  for (const st of src.statements) {
    if (ts.isImportDeclaration(st) && ts.isStringLiteral(st.moduleSpecifier) && st.moduleSpecifier.text === 'lucide-react') {
      const named = st.importClause?.namedBindings;
      if (named && ts.isNamedImports(named)) for (const e of named.elements) icons.add(e.name.text);
    }
  }
  const attrs = (el: ts.JsxOpeningLikeElement) => new Map(el.attributes.properties.filter(ts.isJsxAttribute).map((a) => [a.name.getText(src), a.initializer]));
  const literal = (v: ts.JsxAttributeValue | undefined) => (v && ts.isStringLiteral(v) ? v.text : null);
  const isIcon = (n: ts.Node) => (ts.isJsxSelfClosingElement(n) || ts.isJsxElement(n))
    && icons.has((ts.isJsxElement(n) ? n.openingElement : n).tagName.getText(src));

  const visit = (node: ts.Node) => {
    if (ts.isJsxElement(node) || ts.isJsxSelfClosingElement(node)) {
      const open = ts.isJsxElement(node) ? node.openingElement : node;
      const tag = open.tagName.getText(src);
      const a = attrs(open);
      if (literal(a.get('role')) === 'radio' && a.has('aria-pressed')) pressedRadios.push(at(node, tag));
      if (ts.isJsxElement(node) && CONTROLS.has(tag)) {
        const kids = node.children.filter((k) => !(ts.isJsxText(k) && !k.text.trim()));
        if (kids.length > 0 && kids.every(isIcon) && !a.has('aria-label') && !a.has('aria-labelledby')) nameless.push(at(node, tag));
        for (const k of kids) {
          if (!ts.isJsxElement(k) || k.openingElement.tagName.getText(src) !== 'span') continue;
          const cls = literal(attrs(k.openingElement).get('className'));
          if (cls?.split(/\s+/).includes('hide-sm')) hidden.push(at(k, `${tag} > span.hide-sm`));
        }
      }
    }
    ts.forEachChild(node, visit);
  };
  visit(src);
  return { nameless, hidden, pressedRadios };
}

function scan() {
  const all = files(SRC).map((f) => scanText(path.relative(SRC, f), fs.readFileSync(f, 'utf8')));
  return {
    nameless: all.flatMap((r) => r.nameless),
    hidden: all.flatMap((r) => r.hidden),
    pressedRadios: all.flatMap((r) => r.pressedRadios),
  };
}

const list = (found: Found[]) => found.map((f) => `${f.file}:${f.line}  ${f.what}`).join('\n');
const { nameless, hidden, pressedRadios } = scan();

describe('accessibility guards (lot 13)', () => {
  it('names every button and link that shows only an icon', () => {
    expect(list(nameless)).toBe('');
  });

  it('keeps the words of a control for screen readers when a phone hides them', () => {
    expect(list(hidden)).toBe('');
  });

  it('marks a picked radio with aria-checked, not aria-pressed', () => {
    expect(list(pressedRadios)).toBe('');
  });

  it('finds each of these in a file that has them', () => {
    // A guard that reads nothing would pass for the wrong reason.
    const bad = scanText('bad.tsx', `
      import { Share2, X } from 'lucide-react';
      export const A = () => <>
        <button type="button" title="Close"><X size={16} /></button>
        <Button><Share2 size={15} /> <span className="hide-sm">Share</span></Button>
        <button type="button" role="radio" aria-checked={true} aria-pressed={true}>Dark</button>
        <button type="button" aria-label="Close"><X size={16} /></button>
      </>;`);
    expect(bad.nameless.map((f) => f.line)).toEqual([4]);
    expect(bad.hidden.map((f) => f.line)).toEqual([5]);
    expect(bad.pressedRadios.map((f) => f.line)).toEqual([6]);
  });
});
