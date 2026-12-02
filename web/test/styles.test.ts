// The design tokens stay the one place a design pass changes (lot 11): every colour is a
// token from styles/tokens.css, every variable the code reads is defined there or next to
// where it is used, and the names retired by the design system's rename never come back.

import fs from 'node:fs';
import path from 'node:path';
import { describe, expect, it } from 'vitest';

const SRC = path.resolve(import.meta.dirname, '../src');
const TOKENS = path.join(SRC, 'styles/tokens.css');

function files(dir: string, ext: RegExp): string[] {
  return fs.readdirSync(dir, { withFileTypes: true }).flatMap((d) => {
    const p = path.join(dir, d.name);
    if (d.isDirectory()) return d.name === 'public' ? [] : files(p, ext);
    return ext.test(d.name) ? [p] : [];
  });
}

const css = files(SRC, /\.css$/);
const code = files(SRC, /\.tsx?$/).filter((f) => !f.endsWith('.d.ts'));
const read = (f: string) => fs.readFileSync(f, 'utf8');
const rel = (f: string) => path.relative(SRC, f);
/** CSS without its comments, so a comment may name an old token or a colour. */
const stripComments = (s: string) => s.replace(/\/\*[\s\S]*?\*\//g, '');

/** Names the design system's rename retired (implementing.md), with what replaced them. */
const RETIRED: Array<[RegExp, string]> = [
  [/--color-bg(?![\w-])/, '--color-canvas'],
  [/--color-surface-[23](?![\w-])/, '--color-surface-sunken or --color-surface-strong'],
  [/--color-border(-strong)?(?![\w-])/, '--color-line, --color-line-strong or --color-line-control'],
  [/--color-text(?![\w-])/, '--color-ink'],
  [/--color-(muted|faint)(?![\w-])/, '--color-ink-muted or --color-ink-faint'],
  [/--color-accent-contrast(?![\w-])/, '--color-on-accent'],
  [/--color-on-solid(?![\w-])/, '--color-on-accent, --color-on-danger, --color-on-person or --color-picture-ground'],
  [/(?<![a-z-])--(st|kind|chart|mark)-/, 'the --color-status-, --color-kind-, --color-chart- and --color-mark- tokens'],
  [/--shadow-(1|2|pop)(?![\w-])/, '--shadow-xs, sm, md or lg'],
  [/--space-7(?![\w-])/, '--space-12 (the steps were renamed: 5 is 20px now, 6 is 24px, 8 is 32px)'],
  [/--radius-pill(?![\w-])/, '--radius-full'],
  [/--text-(read|title)(?![\w-])/, 'the draft- and read- type styles'],
  [/(?<![a-z-])--(measure|header-h|page-max|panel-w)(?![\w-])/, 'the --size-* tokens'],
];

describe('design tokens', () => {
  const tokens = read(TOKENS);
  const defined = new Set([...tokens.matchAll(/(--[a-z0-9-]+)\s*:/g)].map((m) => m[1]));
  // Variables a component sets for itself: in a stylesheet, or in a style prop.
  for (const f of css) for (const m of stripComments(read(f)).matchAll(/(--[a-z0-9-]+)\s*:/g)) defined.add(m[1]);
  for (const f of code) for (const m of read(f).matchAll(/['"](--[a-z0-9-]+)['"]/g)) defined.add(m[1]);

  it('every variable the code reads is defined', () => {
    const missing: string[] = [];
    for (const f of [...css, ...code]) {
      const text = f.endsWith('.css') ? stripComments(read(f)) : read(f);
      for (const m of text.matchAll(/var\((--[a-z0-9-]+)/g)) if (!defined.has(m[1])) missing.push(`${rel(f)}: ${m[1]}`);
      // The chart theme reads tokens by name, without var().
      for (const m of text.matchAll(/v\(`?['"]?(--[a-z0-9-]+)/g)) if (!m[1].endsWith('-') && !defined.has(m[1])) missing.push(`${rel(f)}: ${m[1]}`);
    }
    expect(missing).toEqual([]);
  });

  it('no retired token name comes back', () => {
    const found: string[] = [];
    for (const f of [...css, ...code]) {
      const text = f.endsWith('.css') ? stripComments(read(f)) : read(f);
      for (const [re, now] of RETIRED) if (re.test(text)) found.push(`${rel(f)}: ${re.source} (now ${now})`);
    }
    expect(found).toEqual([]);
  });

  it('colours are tokens: no raw colour outside tokens.css', () => {
    const found: string[] = [];
    const raw = /#[0-9a-fA-F]{3,8}\b|\b(rgba?|hsla?|oklch)\(/;
    for (const f of css.filter((x) => x !== TOKENS)) {
      // Declarations only: a selector such as #root is not a colour.
      for (const m of stripComments(read(f)).matchAll(/:\s*([^;{}]*)[;}]/g)) if (raw.test(m[1])) found.push(`${rel(f)}: ${m[1].trim()}`);
    }
    for (const f of code) {
      for (const m of read(f).matchAll(/['"`](#[0-9a-fA-F]{6}|#[0-9a-fA-F]{3}|(rgba?|hsla?)\([^'"`]*\))['"`]/g)) found.push(`${rel(f)}: ${m[1]}`);
    }
    expect(found).toEqual([]);
  });
});
