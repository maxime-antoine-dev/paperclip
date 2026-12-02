// Replacing or removing a document must leave the file as the row describes it, even when
// the database write fails after the file moved.

import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import { afterEach, beforeEach, describe, expect, it } from 'vitest';
import type { Config } from '../config/config';
import { SourceDocumentsService, type DocumentUpload } from './source-documents.service';

const upload = (text: string): DocumentUpload => ({ data: Buffer.from(text), name: 'a.txt', mime: 'text/plain', size: text.length, hash: text });
const fail = () => Promise.reject(new Error('the row could not be written'));

describe('SourceDocumentsService: a document and its row never disagree', () => {
  let dir: string;
  let docs: SourceDocumentsService;
  const file = () => path.join(dir, 'sources', 'u1', 's1');
  const read = () => (fs.existsSync(file()) ? fs.readFileSync(file(), 'utf8') : null);
  const leftovers = () => fs.readdirSync(path.join(dir, 'sources', 'u1')).filter((n) => n !== 's1');

  beforeEach(async () => {
    dir = fs.mkdtempSync(path.join(os.tmpdir(), 'paperclip-docs-'));
    docs = new SourceDocumentsService({ dataDir: dir, maxDocumentBytes: 1 << 20 } as Config);
    await docs.save('u1', 's1', upload('old'));
  });
  afterEach(() => fs.rmSync(dir, { recursive: true, force: true }));

  it('replaces the document once the row is written', async () => {
    expect(await docs.replace('u1', 's1', upload('new'), () => Promise.resolve('ok'))).toBe('ok');
    expect(read()).toBe('new');
    expect(leftovers()).toEqual([]);
  });

  it('keeps the old document when the row cannot be written', async () => {
    await expect(docs.replace('u1', 's1', upload('new'), fail)).rejects.toThrow('could not be written');
    expect(read()).toBe('old');
    expect(leftovers()).toEqual([]);
  });

  it('adds no document when the first one cannot be recorded', async () => {
    await docs.remove('u1', 's1');
    await expect(docs.replace('u1', 's1', upload('new'), fail)).rejects.toThrow();
    expect(read()).toBe(null);
    expect(leftovers()).toEqual([]);
  });

  it('removes the document once the row is written, and puts it back otherwise', async () => {
    await expect(docs.detach('u1', 's1', fail)).rejects.toThrow();
    expect(read()).toBe('old');
    await docs.detach('u1', 's1', () => Promise.resolve(null));
    expect(read()).toBe(null);
    expect(leftovers()).toEqual([]);
  });

  it('runs overlapping changes to one document one after the other', async () => {
    const order: string[] = [];
    let release!: () => void;
    const slow = new Promise<void>((r) => { release = r; });
    const first = docs.replace('u1', 's1', upload('a'), async () => { order.push('replace starts'); await slow; order.push('replace ends'); });
    const second = docs.detach('u1', 's1', () => { order.push('detach'); return Promise.resolve(); });
    await new Promise((r) => setTimeout(r, 20));
    expect(order).toEqual(['replace starts']);
    release();
    await Promise.all([first, second]);
    expect(order).toEqual(['replace starts', 'replace ends', 'detach']);
    expect(read()).toBe(null);
    expect(leftovers()).toEqual([]);
  });

  it('removes nothing when there was no document', async () => {
    await docs.remove('u1', 's1');
    await expect(docs.detach('u1', 's1', () => Promise.resolve('ok'))).resolves.toBe('ok');
  });
});
