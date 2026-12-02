// Guardrail: applyOp and everything it calls must give the same board in every browser and
// on the API, which replay the same log. So core reads no clock, no randomness and no
// locale. The one exception is newId: ids are made before a change is logged, never while
// replaying it.

import fs from 'node:fs';
import path from 'node:path';
import { describe, expect, it } from 'vitest';

const SRC = path.join(import.meta.dirname, '..', 'src');

const BANNED: [string, RegExp][] = [
  ['the clock (Date.now)', /\bDate\.now\s*\(/],
  ['the clock (new Date())', /\bnew Date\s*\(\s*\)/],
  ['randomness (Math.random)', /\bMath\.random\s*\(/],
  ['randomness (getRandomValues, randomUUID)', /\b(getRandomValues|randomUUID)\s*\(/],
  ['locale-dependent sorting (localeCompare, Intl.Collator)', /\.localeCompare\s*\(|\bIntl\.Collator\b/],
];

/** The body of newId, the one function allowed to use the clock and randomness. */
const NEW_ID = /export function newId\([^)]*\): string \{[\s\S]*?\n\}/;

describe('guardrail: core is deterministic', () => {
  const files = fs.readdirSync(SRC).filter((f) => f.endsWith('.ts')).map((f) => ({ name: f, text: fs.readFileSync(path.join(SRC, f), 'utf8') }));

  it('scans the core sources', () => {
    expect(files.map((f) => f.name)).toContain('ops.ts');
  });

  it('reads no clock, randomness or locale outside newId', () => {
    const found = files.flatMap(({ name, text }) => {
      const scanned = name === 'model.ts' ? text.replace(NEW_ID, '') : text;
      return BANNED.filter(([, re]) => re.test(scanned)).map(([what]) => `${name}: ${what}`);
    });
    expect(found).toEqual([]);
  });

  it('still finds newId, so the exception above is not hiding something else', () => {
    expect(files.find((f) => f.name === 'model.ts')?.text).toMatch(NEW_ID);
  });
});
