// Guardrail: controllers dispatch through CommandBus and QueryBus, and ESLint's
// no-restricted-imports enforces it (api/eslint.config.mjs). An inline disable is how such
// a rule gets bypassed, so none is allowed: a genuine transport collaborator goes in the
// ignores list of eslint.config.mjs, with its reason, where it can be reviewed.

import fs from 'node:fs';
import path from 'node:path';
import { describe, expect, it } from 'vitest';

const SRC = path.join(__dirname, '..');

function controllers(dir: string): string[] {
  return fs.readdirSync(dir).flatMap((name) => {
    const p = path.join(dir, name);
    if (fs.statSync(p).isDirectory()) return controllers(p);
    return p.endsWith('.controller.ts') ? [p] : [];
  });
}

describe('guardrail: no controller switches off the CQRS import rule', () => {
  const files = controllers(SRC).map((p) => ({ path: path.relative(SRC, p), text: fs.readFileSync(p, 'utf8') }));

  it('finds the controllers (so the scan itself is not broken)', () => {
    expect(files.length).toBeGreaterThanOrEqual(12);
  });

  it('has no inline disable of no-restricted-imports', () => {
    expect(files.filter(({ text }) => /eslint-disable[^\n]*no-restricted-imports/.test(text)).map((f) => f.path)).toEqual([]);
  });

  it('never injects a repository, a DataSource or an EntityManager', () => {
    expect(files.filter(({ text }) => /\b(DataSource|EntityManager|InjectRepository|Repository<)\b/.test(text)).map((f) => f.path)).toEqual([]);
  });
});
