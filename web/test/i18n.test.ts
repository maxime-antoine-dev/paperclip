// The French interface stays whole (lot 6). The code is read with the TypeScript parser:
// every t('…') and tn(n, '…', '…') key needs a French line, no French line is left over,
// placeholders survive translation, and no English sentence is left on screen outside t()
// (as JSX text, in an attribute people read or hear, or in a toast).

import fs from 'node:fs';
import path from 'node:path';
import ts from 'typescript';
import { describe, expect, it } from 'vitest';
import { AI_PROVIDERS } from '@paperclip/core/ai';
import { CHART_KINDS, rolesOf } from '@paperclip/core/charts';
import { COLUMN_TYPES } from '@paperclip/core/data';
import { PROMPT_VARIANTS } from '@paperclip/core/exchange';
import { KINDS, STATUSES } from '@paperclip/core/model';
import { REPORT_REASONS } from '@paperclip/core/moderation';
import { BUILT_IN_PROMPTS, PROMPT_ANSWERS, PROMPT_SCOPES, PROMPT_VARIABLES } from '@paperclip/core/prompts';
import { AUDIENCES } from '@paperclip/core/publishing';
import { DOCUMENT_TYPES, SOURCE_KINDS } from '@paperclip/core/sources';
import { AGGREGATES, FILTER_OPS, STEP_LABELS } from '@paperclip/core/steps';
import { ALIGNS, CAPS, CAPTION_PLACES, FIGURE_ALIGNS, NUMBER_PLACES, PAGE_SIZES, TEXT_KINDS } from '@paperclip/core/layout';
import { CITATION_STYLES, PRESETS } from '@paperclip/core/writing';
import { fr, FR_PARTS } from '../src/i18n/fr.ts';

const SRC = path.resolve(import.meta.dirname, '../src');

/** Attributes people read or hear. */
const READ = new Set(['aria-label', 'title', 'placeholder', 'alt', 'label', 'hint', 'text', 'help', 'description', 'confirm', 'empty']);

/** Text that is the same in every language: names, symbols, formats. */
const SAME = new Set([
  'paperclip', 'Claude', 'ChatGPT', 'Markdown', 'Word', 'PDF', 'DOI', 'ISBN', 'URL', 'BibTeX', 'RIS', 'CSV', 'JSON', 'MCP', 'OK', 'ORCID',
  'Zotero', 'Ollama', 'OpenAI', 'Anthropic', 'OpenRouter', 'GitHub', 'AGPL', 'Ctrl', '⌘', 'Esc', 'px', 'PNG', 'SVG', 'UTF-8', 'EUR',
]);
const same = (s: string) => SAME.has(s) || /^(https?:\/\/|www\.)\S*$/.test(s) || !/\p{L}{2,}/u.test(s.replace(/\{\w+\}/g, '')) || s.split(/[\s/,·:()]+/).filter(Boolean).every((w) => SAME.has(w) || !/\p{L}{2,}/u.test(w));

type Found = { file: string; line: number; text: string };

function files(dir: string): string[] {
  return fs.readdirSync(dir, { withFileTypes: true }).flatMap((d) => {
    const p = path.join(dir, d.name);
    if (d.isDirectory()) return d.name === 'i18n' ? [] : files(p);
    return /\.tsx?$/.test(d.name) && !d.name.endsWith('.d.ts') ? [p] : [];
  });
}

function scan() {
  const keys: Found[] = [];
  const bare: Found[] = [];
  for (const file of files(SRC)) {
    const text = fs.readFileSync(file, 'utf8');
    const src = ts.createSourceFile(file, text, ts.ScriptTarget.Latest, true, file.endsWith('.tsx') ? ts.ScriptKind.TSX : ts.ScriptKind.TS);
    const at = (node: ts.Node, s: string): Found => ({ file: path.relative(SRC, file), line: src.getLineAndCharacterOfPosition(node.getStart(src)).line + 1, text: s });
    const literal = (n: ts.Node | undefined) => (n && (ts.isStringLiteral(n) || ts.isNoSubstitutionTemplateLiteral(n)) ? n.text : null);
    // The words of a string or template written in place (null: something else).
    const written = (n: ts.Node): string | null => {
      if (ts.isParenthesizedExpression(n)) return written(n.expression);
      if (ts.isStringLiteral(n) || ts.isNoSubstitutionTemplateLiteral(n)) return n.text;
      if (ts.isTemplateExpression(n)) return [n.head.text, ...n.templateSpans.map((s) => s.literal.text)].join('{…}');
      return null;
    };
    const visit = (node: ts.Node) => {
      if (ts.isCallExpression(node) && ts.isIdentifier(node.expression)) {
        const name = node.expression.text;
        if (name === 't') {
          const k = literal(node.arguments[0]);
          if (k != null) keys.push(at(node, k));
          else if (node.arguments[0] && ts.isTemplateExpression(node.arguments[0])) bare.push(at(node, `t() needs a plain string, with {placeholders}: ${node.arguments[0].getText(src)}`));
        } else if (name === 'tn') {
          for (const a of node.arguments.slice(1, 3)) {
            const k = literal(a);
            if (k != null) keys.push(at(node, k));
          }
        } else if (name === 'toast') {
          const s = node.arguments[0] && written(node.arguments[0]);
          if (s != null && !same(s)) bare.push(at(node, `toast: ${s}`));
        }
      }
      if (ts.isJsxText(node)) {
        const s = node.text.replace(/\s+/g, ' ').trim();
        if (s && !same(s)) bare.push(at(node, s));
      }
      if (ts.isJsxAttribute(node) && READ.has(node.name.getText(src)) && node.initializer) {
        const init = node.initializer;
        const s = ts.isStringLiteral(init) ? init.text : ts.isJsxExpression(init) && init.expression ? written(init.expression) : null;
        if (s != null && !same(s)) bare.push(at(node, `${node.name.getText(src)}="${s}"`));
      }
      ts.forEachChild(node, visit);
    };
    visit(src);
  }
  return { keys, bare };
}

/** The labels core defines that the screens show through t(label). */
const coreLabels = (): string[] => [
  ...KINDS.map((k) => k.label),
  ...STATUSES.flatMap((s) => [s.label, s.help]),
  ...CITATION_STYLES.flatMap((c) => [c.label, c.help]),
  ...PRESETS.flatMap((p) => [p.label, p.help]),
  ...TEXT_KINDS.flatMap((k) => [k.label, k.help]),
  ...[...CAPS, ...ALIGNS, ...NUMBER_PLACES, ...PAGE_SIZES.filter((p) => p.id !== 'a4'), ...FIGURE_ALIGNS, ...CAPTION_PLACES].map((x) => x.label),
  ...SOURCE_KINDS.map((k) => k.label),
  ...Object.values(DOCUMENT_TYPES).map((d) => d.label),
  ...AUDIENCES.flatMap((a) => [a.label, a.help]),
  ...CHART_KINDS.flatMap((k) => [k.label, k.good]),
  ...CHART_KINDS.flatMap((k) => rolesOf(k.id).map((r) => r.label)),
  ...COLUMN_TYPES.map((c) => c.label),
  ...Object.values(STEP_LABELS),
  ...FILTER_OPS.map((f) => f.label),
  ...AGGREGATES.map((a) => a.label),
  ...PROMPT_SCOPES.map((s) => s.label),
  ...PROMPT_ANSWERS.flatMap((a) => [a.label, a.help]),
  ...PROMPT_VARIABLES.map((v) => v.help),
  ...BUILT_IN_PROMPTS.flatMap((p) => [p.name, p.help]),
  ...PROMPT_VARIANTS.flatMap((v) => [v.label, v.help]),
  ...AI_PROVIDERS.map((p) => p.label),
  ...REPORT_REASONS.flatMap((r) => [r.label, r.help]),
];

const placeholders = (s: string) => [...s.matchAll(/\{(\w+)\}/g)].map((m) => m[1]).sort().join(',');
const list = (found: Found[]) => found.map((f) => `${f.file}:${f.line}  ${f.text}`).join('\n');

describe('the French interface', () => {
  const { keys, bare } = scan();

  it('leaves no English on screen outside t()', () => {
    expect(list(bare)).toBe('');
  });

  it('translates every sentence the screens show', () => {
    expect(list(keys.filter((k) => fr[k.text] == null))).toBe('');
    expect(coreLabels().filter((l) => fr[l] == null)).toEqual([]);
  });

  it('keeps no translation of a sentence that is gone', () => {
    const used = new Set([...keys.map((k) => k.text), ...coreLabels()]);
    expect(Object.keys(fr).filter((k) => !used.has(k))).toEqual([]);
  });

  it('keeps the placeholders, and says the same thing in every part', () => {
    expect(Object.entries(fr).filter(([k, v]) => placeholders(k) !== placeholders(v)).map(([k, v]) => `${k} → ${v}`)).toEqual([]);
    const seen = new Map<string, string>();
    const clash: string[] = [];
    for (const [part, dict] of Object.entries(FR_PARTS)) {
      for (const [k, v] of Object.entries(dict)) {
        const before = seen.get(k);
        if (before != null && before !== v) clash.push(`${part}: ${k} → ${v} (elsewhere: ${before})`);
        seen.set(k, v);
      }
    }
    expect(clash).toEqual([]);
  });

  it('writes French punctuation with a no-break space', () => {
    // A plain space before : ; ? ! or inside « » would let the line break there.
    expect(Object.values(fr).filter((v) => / [:;?!»]|« /.test(v))).toEqual([]);
  });
});
