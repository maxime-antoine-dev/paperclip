import fs from 'node:fs';
import { describe, expect, it } from 'vitest';
import { importBoard } from '../src/importer.ts';
import { INBOX, type Actor } from '../src/model.ts';

const me: Actor = { kind: 'user', id: 'u1', name: 'Me' };
const NOW = '2026-12-02T12:00:00.000Z';

// The original local board app's format, as written by article/board/server.js.
const legacy = {
  meta: { title: 'My article', claudeLastPass: '2026-12-02T09:55:34Z' },
  topics: [{ id: 'inbox', title: 'Unsorted', blurb: '' }, { id: 'hook', title: 'The hook', blurb: 'Opening' }],
  capsules: [
    {
      id: 'c-001', title: 'A quote', type: 'quote', status: 'written', topic: 'hook', order: 0, detail: 'd', source: 's',
      link: 'https://example.org', repo: 'fig4', image: 'fig4.png', next: '', check: 'verify page', optional: false,
      origin: 'claude', review: 'done', createdAt: '2026-12-02T08:16:56Z', updatedAt: '2026-12-02T09:00:00Z',
      history: [{ at: '2026-12-02T08:16:56Z', by: 'you', note: 'Added' }, { at: '2026-12-02T09:00:00Z', by: 'claude', note: 'Enhanced' }],
    },
    { id: 'c-002', title: 'Odd one', type: 'meme', status: 'later', topic: 'gone', order: 3 },
  ],
  trash: [{ id: 'c-003', title: 'Old', type: 'idea', status: 'new', topic: 'hook', deletedAt: '2026-12-01T00:00:00Z', deletedBy: 'you' }],
};

describe('importBoard', () => {
  it('converts the original board format', () => {
    const { title, board, warnings } = importBoard(legacy, me, NOW);
    expect(title).toBe('My article');
    expect(board.topics.map((t) => t.id)).toEqual([INBOX, 'hook']);
    const c = board.capsules.find((x) => x.id === 'c-001')!;
    expect(c).toMatchObject({ ref: 'fig4', aiRequest: 'done', origin: { kind: 'ai', name: 'Claude' }, topic: 'hook' });
    expect(c.history.map((h) => h.by.kind)).toEqual(['user', 'ai']);
    expect(c).not.toHaveProperty('repo');
    expect(board.trash[0]).toMatchObject({ id: 'c-003', deletedBy: me });
    // Unknown kind, status and topic fall back, with a warning.
    expect(board.capsules.find((x) => x.id === 'c-002')).toMatchObject({ type: 'idea', status: 'new', topic: INBOX, order: 0 });
    expect(warnings.join(' ')).toMatch(/unknown kind "meme"/);
  });

  it('re-imports its own export unchanged', () => {
    const first = importBoard(legacy, me, NOW).board;
    const again = importBoard({ format: 'paperclip-board', title: 'Again', ...first }, me, NOW);
    expect(again.title).toBe('Again');
    expect(again.board.capsules).toEqual(first.capsules);
    expect(again.board.topics).toEqual(first.topics);
  });

  it('refuses files that are not boards', () => {
    expect(() => importBoard([], me, NOW)).toThrow(/not a board/);
    expect(() => importBoard({ capsules: [] }, me, NOW)).toThrow(/not a board/);
  });

  // The author's real board, when this repo sits next to the chess project (skipped elsewhere).
  const real = new URL('../../../chess/article/board/data/board.json', import.meta.url);
  it.skipIf(!fs.existsSync(real))('imports the chess article board without losing a capsule', () => {
    const raw = JSON.parse(fs.readFileSync(real, 'utf8'));
    const { board, warnings } = importBoard(raw, me, NOW);
    expect(board.capsules).toHaveLength(raw.capsules.length);
    expect(board.topics).toHaveLength(raw.topics.length);
    expect(warnings).toEqual([]);
  });
});

describe('charts in a board file (lot 8)', () => {
  it('keeps a chart that reads, and leaves out a broken one with a warning', () => {
    const file = {
      topics: [], capsules: [
        { id: 'c-a', title: 'A', type: 'figure', status: 'new', topic: 'inbox', chart: { kind: 'bar', x: 'c', y: ['v'] } },
        { id: 'c-b', title: 'B', type: 'figure', status: 'new', topic: 'inbox', chart: { kind: 'sunburst' } },
      ],
    };
    const r = importBoard(file, me, NOW);
    expect(r.board.capsules[0].chart).toMatchObject({ kind: 'bar', y: ['v'] });
    expect(r.board.capsules[1]).not.toHaveProperty('chart');
    expect(r.warnings.join(' ')).toContain('its chart could not be read');
  });
});

describe('writing in a board file (lot 4)', () => {
  it('keeps the written text and the settings that read, and warns about the others', () => {
    const file = {
      topics: [{ id: 't-a', title: 'A' }],
      capsules: [{ id: 'c-a', title: 'A', type: 'text', status: 'written', topic: 't-a', text: '  Some *text*.  ' }, { id: 'c-b', title: 'B', type: 'idea', status: 'new', topic: 't-a', text: 42 }],
      writing: { preset: 'podcast', citations: 'mla', style: 'Warm.', length: 1200 },
    };
    const r = importBoard(file, me, NOW);
    expect(r.board.capsules.find((c) => c.id === 'c-a')?.text).toBe('Some *text*.');
    expect(r.board.capsules.find((c) => c.id === 'c-b')).not.toHaveProperty('text');
    // A file from before lot 6 chose no language, and its board still has none.
    expect(r.board.writing).toEqual({ preset: 'podcast', citations: 'numbered', style: 'Warm.', length: 1200 });
    expect(importBoard({ ...file, writing: { language: 'fr' } }, me, NOW).board.writing?.language).toBe('fr');
    expect(importBoard({ ...file, writing: { language: 'xx' } }, me, NOW).board.writing).not.toHaveProperty('language');
    expect(r.warnings).toContain('Writing settings: A citation style is notes, author-date or numbered.');
    expect(importBoard({ topics: [], capsules: [] }, me, NOW).board).not.toHaveProperty('writing');
  });

  it('keeps tags and a date, and leaves out ones that do not read, with a warning', () => {
    const file = {
      topics: [],
      capsules: [
        { id: 'c-a', title: 'A', type: 'idea', status: 'new', tags: ['housing', '#Housing', 'Lyon'], date: '2021-05' },
        { id: 'c-b', title: 'B', type: 'idea', status: 'new', tags: 'not, a list, but read', date: '2023-02-30' },
        { id: 'c-c', title: 'C', type: 'idea', status: 'new', tags: [42] },
      ],
    };
    const r = importBoard(file, me, NOW);
    const by = (id: string) => r.board.capsules.find((c) => c.id === id);
    expect(by('c-a')).toMatchObject({ tags: ['housing', 'Lyon'], date: '2021-05' });
    expect(by('c-b')).toMatchObject({ tags: ['not', 'a list', 'but read'] });
    expect(by('c-b')).not.toHaveProperty('date');
    expect(by('c-c')).not.toHaveProperty('tags');
    expect(r.warnings).toEqual(['Capsule "B": its date was left out (There is no 2023-02-30.)', 'Capsule "C": its tags were left out (A tag must be text.)']);
  });

  it('names a missing inbox in the piece’s language, and keeps one that came with the file', () => {
    expect(importBoard({ topics: [], capsules: [], writing: { language: 'fr' } }, me, NOW).board.topics[0]).toEqual({ id: INBOX, title: 'À trier', blurb: '' });
    expect(importBoard({ topics: [], capsules: [] }, me, NOW).board.topics[0].title).toBe('Unsorted');
    expect(importBoard({ topics: [{ id: INBOX, title: 'Inbox' }], capsules: [], writing: { language: 'fr' } }, me, NOW).board.topics[0].title).toBe('Inbox');
  });
});
