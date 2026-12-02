// Reading the import format: what chatbots actually answer (fences, chatter, slips), library
// exports, and the prompts that ask for it.

import { describe, expect, it } from 'vitest';
import {
  ImportError, PROMPT_VARIANTS, extractJson, importPrompt, libraryExport, readImport, readImportText,
} from '../src/shared/exchange.ts';
import { completeSource } from '../src/shared/sources.ts';

const answer = (json: string) => `Sure! Here is the export of our conversation:\n\n\`\`\`json\n${json}\n\`\`\`\n\nLet me know if you want changes.`;

describe('extractJson', () => {
  it('finds the JSON inside a code fence with chatter around it', () => {
    expect(extractJson(answer('{"sources": []}'))).toEqual({ sources: [] });
  });

  it('finds the JSON between braces when there is no fence', () => {
    expect(extractJson('Here you go: {"a": 1} hope it helps')).toEqual({ a: 1 });
  });

  it('repairs trailing commas and curly quotes', () => {
    expect(extractJson('{"a": [1, 2,], }')).toEqual({ a: [1, 2] });
    expect(extractJson('{“a”: “b”}')).toEqual({ a: 'b' });
  });

  it('says why when there is no JSON at all', () => {
    expect(() => extractJson('')).toThrow(/Paste the answer/);
    expect(() => extractJson('I could not find any sources.')).toThrow(ImportError);
  });
});

describe('readImport', () => {
  const doc = {
    format: 'paperclip-import', formatVersion: 1,
    sources: [
      { id: 's1', kind: 'journal article', title: 'Chess and gender', authors: ['Smith, Ann', 'Lee, Bo'], year: '2019', journal: 'Nature', doi: 'https://doi.org/10.1/abc' },
      { id: 's2', title: 'A remembered book', author: 'Doe, Jane; Roe, Rick', year: 'n.d.' },
      { id: 's1', title: 'Same id twice', url: 'https://example.org' },
    ],
    topics: [{ id: 't1', title: 'The hook' }, 'Context'],
    capsules: [
      { title: 'Ratings gap', kind: 'statistic', detail: '“A gap of 300 points.”', source: 's1', page: 'p. 4', topic: 't1' },
      { text: 'No title, so the text stands in for one', type: 'quotation', source: 'Unknown Report 2020', topic: 'Context' },
      { title: 'Inline source', kind: 'study', source: { title: 'Inline paper', doi: '10.2/xyz' }, topic: 'New section' },
      { title: 'Odd kind', kind: 'meme' },
      { kind: 'idea' },
    ],
  };

  it('reads sources, topics and capsules with their links', () => {
    const d = readImport(doc);
    expect(d.origin).toBe('conversation');
    expect(d.sources.map((s) => s.key)).toEqual(['s1', 's2', 's1-3', 's4', 's5']);
    expect(d.sources[0].fields).toMatchObject({
      kind: 'article', kindUnsure: false, authors: ['Smith, Ann', 'Lee, Bo'], year: 2019, publishedIn: 'Nature', doi: '10.1/abc',
    });
    expect(d.sources[1].fields).toMatchObject({ authors: ['Doe, Jane', 'Roe, Rick'], year: null, kind: 'other', kindUnsure: true });
    expect(d.topics.map((t) => t.title)).toEqual(['The hook', 'Context', 'New section']);
    const [gap, noTitle, inline, odd] = d.capsules;
    expect(gap).toMatchObject({ type: 'external', source: 's1', locator: 'p. 4', topic: 't1' });
    expect(noTitle).toMatchObject({ title: 'No title, so the text stands in for one', type: 'quote', source: 's4', topic: 't2' });
    expect(d.sources.find((s) => s.key === 's4')?.fields.title).toBe('Unknown Report 2020');
    expect(inline.source).toBe('s5');
    expect(d.sources.find((s) => s.key === 's5')?.fields).toMatchObject({ kind: 'article', doi: '10.2/xyz' });
    expect(odd).toMatchObject({ type: 'idea', topic: null });
  });

  it('names the item and field of every problem', () => {
    const d = readImport(doc);
    expect(d.capsules[3].warnings).toEqual(['Capsule 4 (“Odd kind”): unknown kind “meme”, set to Idea.']);
    expect(d.capsules[1].warnings[0]).toMatch(/^Capsule 2 .*“Unknown Report 2020” is not in "sources"/);
    expect(d.warnings).toContain('Capsule 5 has no title and no text, so it was skipped.');
    const bad = readImport({ sources: [{ title: 'T', year: 'soon', accessed: 'yesterday-ish' }] });
    expect(bad.sources[0].warnings).toEqual([
      'Source 1 (“T”): The accessed date "yesterday-ish" is not a date (use YYYY-MM-DD).',
      'Source 1 (“T”): The year "soon" is not a year.',
    ]);
  });

  it('accepts a bare list of sources and CSL-style fields', () => {
    const d = readImport([{ title: 'CSL item', author: [{ family: 'Arendt', given: 'Hannah' }], issued: { 'date-parts': [[1963, 2]] }, 'container-title': 'The New Yorker' }]);
    expect(d.sources[0].fields).toMatchObject({ authors: ['Arendt, Hannah'], year: 1963, publishedIn: 'The New Yorker' });
  });

  it('sends project exports to the project import and refuses empty files', () => {
    expect(() => readImport({ format: 'paperclip-board', topics: [], capsules: [] })).toThrow(/project export/);
    expect(() => readImport({ hello: 'world' })).toThrow(/Nothing to import/);
    expect(() => readImport({ sources: [] })).toThrow(/empty/);
    expect(() => readImport('text')).toThrow(ImportError);
  });

  it('warns about a newer format version but still reads it', () => {
    const d = readImport({ format: 'paperclip-import', formatVersion: 9, sources: [{ title: 'T' }] });
    expect(d.warnings[0]).toMatch(/newer version/);
  });

  it('reads its own library export back, documents included as names', () => {
    const src = { id: 'src_1', ...completeSource({ title: 'Kept', url: 'https://x.org', note: 'mine', tags: ['a'] }), file: { name: 'k.pdf', mime: 'application/pdf', size: 3 } };
    const d = readImportText(JSON.stringify(libraryExport([src], '2026-12-02T00:00:00.000Z')));
    expect(d.origin).toBe('library');
    expect(d.sources[0]).toMatchObject({ key: 'src_1', file: { name: 'k.pdf' }, fields: { title: 'Kept', note: 'mine', tags: ['a'], kind: 'web' } });
  });
});

describe('importPrompt', () => {
  it('asks for what each variant needs and forbids invented references', () => {
    for (const v of PROMPT_VARIANTS) {
      const p = importPrompt(v.id);
      expect(p).toMatch(/Do not add references from memory/);
      expect(p).toMatch(/Never invent a DOI/);
      // The example in the prompt is itself a valid import.
      const d = readImportText(p);
      expect(d.sources).toHaveLength(1);
      expect(d.capsules).toHaveLength(v.id === 'sources' ? 0 : 1);
      expect(d.topics).toHaveLength(v.id === 'project' ? 1 : 0);
    }
  });
});
