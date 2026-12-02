// Guardrail: every transaction goes through the serializer (transaction-serializer.ts). It
// covers `transaction()` and `save`/`remove`/`softRemove`/`recover` on EntityManager. A
// query runner started by hand, a raw BEGIN, or a query builder told to open its own
// transaction would run beside the others again. And both places that configure a
// DataSource install it.

import fs from 'node:fs';
import path from 'node:path';
import { describe, expect, it } from 'vitest';

const SRC = path.join(__dirname, '..');
const ALLOWED = new Set(['database/transaction-serializer.ts']);

function sourceFiles(dir: string): string[] {
  return fs.readdirSync(dir).flatMap((name) => {
    const p = path.join(dir, name);
    if (fs.statSync(p).isDirectory()) return name === 'migrations' ? [] : sourceFiles(p);
    return p.endsWith('.ts') && !p.endsWith('.spec.ts') ? [p] : [];
  });
}

const BYPASSES: [string, RegExp][] = [
  ['a query runner started by hand', /\.(createQueryRunner|startTransaction|commitTransaction|rollbackTransaction)\s*\(/],
  ['a raw BEGIN, COMMIT or ROLLBACK', /['"`]\s*(BEGIN|COMMIT|ROLLBACK|SAVEPOINT|RELEASE)\b/i],
  ['a query builder opening its own transaction', /\.useTransaction\s*\(\s*true/],
];

describe('guardrail: every transaction waits its turn on the SQLite connection', () => {
  const files = sourceFiles(SRC).map((p) => ({ path: path.relative(SRC, p).split(path.sep).join('/'), text: fs.readFileSync(p, 'utf8') }));

  it('scans source files at all', () => {
    expect(files.length).toBeGreaterThan(50);
  });

  it('opens no transaction outside the serializer', () => {
    const found = files
      .filter((f) => !ALLOWED.has(f.path))
      .flatMap((f) => BYPASSES.filter(([, re]) => re.test(f.text)).map(([what]) => `${f.path}: ${what}`));
    expect(found).toEqual([]);
  });

  it.each(['app.module.ts', 'data-source.ts'])('%s installs the serializer', (p) => {
    expect(files.find((f) => f.path === p)?.text ?? '').toMatch(/^installTransactionSerializer\(\);$/m);
  });
});
