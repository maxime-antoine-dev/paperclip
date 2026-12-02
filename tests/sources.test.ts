// The source library's shared rules: guessing the kind, recognising the same source written two
// ways, and cleaning what people and files send.

import { describe, expect, it } from 'vitest';
import {
  SourceError, citationMeta, cleanSourceFields, completeSource, documentType, duplicateIndex, findDuplicate, guessKind,
  hasNoIdentifier, isbn13, readSourceKind, readYear, sourceKeys, titleFromFileName, urlKey,
} from '../src/shared/sources.ts';

describe('guessKind', () => {
  const cases: [Parameters<typeof guessKind>[0], string, boolean][] = [
    [{ doi: '10.1038/s41586-020-2649-2' }, 'article', true],
    [{ doi: 'https://doi.org/10.5281/zenodo.123' }, 'statistics', false],
    [{ doi: '10.1007/978-3-030-12345-6_4' }, 'chapter', false],
    [{ isbn: '978-2-07-036024-5' }, 'book', true],
    [{ url: 'https://www.youtube.com/watch?v=abc' }, 'video', true],
    [{ url: 'https://youtu.be/abc' }, 'video', true],
    [{ url: 'https://open.spotify.com/episode/xyz' }, 'audio', true],
    [{ url: 'https://www.insee.fr/fr/statistiques/1234' }, 'statistics', true],
    [{ url: 'https://ec.europa.eu/eurostat/databrowser/view/x' }, 'statistics', true],
    [{ url: 'https://www.legifrance.gouv.fr/loda/id/JORF' }, 'official', true],
    [{ url: 'https://www.lemonde.fr/idees/article/2024/01/01/x.html' }, 'news', true],
    [{ url: 'https://arxiv.org/abs/2101.00001' }, 'article', true],
    [{ url: 'https://bsky.app/profile/a/post/b' }, 'social', true],
    [{ url: 'https://fr.wikipedia.org/wiki/Paperclip' }, 'web', true],
    [{ url: 'https://example.org/report.pdf' }, 'report', false],
    [{ url: 'https://example.org/about' }, 'web', false],
    [{ fileName: 'scan.png', mime: 'image/png' }, 'image', true],
    [{ fileName: 'figures.xlsx', mime: '' }, 'statistics', false],
    [{ fileName: 'paper.pdf', mime: 'application/pdf' }, 'report', false],
    [{ fileName: 'interview.mp3', mime: 'audio/mpeg' }, 'audio', false],
    [{}, 'other', false],
  ];
  it.each(cases)('%j is %s', (input, kind, sure) => {
    expect(guessKind(input)).toEqual({ kind, sure });
  });

  it('prefers identifiers over the link', () => {
    expect(guessKind({ doi: '10.1/x', url: 'https://youtube.com/watch?v=1' }).kind).toBe('article');
  });
});

describe('identifiers', () => {
  it('turns ISBN-10 into ISBN-13 and rejects bad checksums', () => {
    expect(isbn13('0-306-40615-2')).toBe('9780306406157');
    expect(isbn13('978-0-306-40615-7')).toBe('9780306406157');
    expect(isbn13('978-0-306-40615-6')).toBeNull();
    expect(isbn13('0-8044-2957-X')).toBe('9780804429573');
  });

  it('gives the same key to the same page written two ways', () => {
    expect(urlKey('https://www.Example.org/a/b/?utm_source=x&b=2&a=1#top')).toBe(urlKey('http://example.org/a/b?a=1&b=2'));
    expect(urlKey('https://youtu.be/abc')).toBe(urlKey('https://www.youtube.com/watch?v=abc&t=10'));
    expect(urlKey('mailto:a@b.c')).toBeNull();
  });

  it('finds a duplicate by DOI, ISBN or link, whatever their spelling', () => {
    const library = [
      { id: 'a', doi: '10.1000/ABC', isbn: '', url: '' },
      { id: 'b', doi: '', isbn: '0-306-40615-2', url: '' },
      { id: 'c', doi: '', isbn: '', url: 'https://example.org/page/' },
    ];
    const index = duplicateIndex(library);
    expect(findDuplicate({ doi: 'https://doi.org/10.1000/abc', isbn: '', url: '' }, index)?.id).toBe('a');
    expect(findDuplicate({ doi: '', isbn: '', url: 'https://doi.org/10.1000/abc' }, index)?.id).toBe('a');
    expect(findDuplicate({ doi: '', isbn: '9780306406157', url: '' }, index)?.id).toBe('b');
    expect(findDuplicate({ doi: '', isbn: '', url: 'http://www.example.org/page' }, index)?.id).toBe('c');
    expect(findDuplicate({ doi: '', isbn: '', url: 'https://example.org/other' }, index)).toBeNull();
    expect(sourceKeys({ doi: 'not a doi', isbn: '123', url: 'nope' })).toEqual([]);
  });

  it('notices a source nobody could find again', () => {
    expect(hasNoIdentifier({ doi: '', isbn: '', url: '' })).toBe(true);
    expect(hasNoIdentifier({ doi: '', isbn: '', url: '' }, { name: 'a.pdf' })).toBe(false);
    expect(hasNoIdentifier({ doi: '', isbn: '', url: 'https://x.org' })).toBe(false);
  });
});

describe('cleaning sources', () => {
  it('reads years the way people write them', () => {
    expect(readYear(2019)).toBe(2019);
    expect(readYear('3 May 2019')).toBe(2019);
    expect(readYear('2019a')).toBe(2019);
    expect(readYear('-400')).toBe(-400);
    expect(readYear('n.d.')).toBeNull();
    expect(readYear('soon')).toBeUndefined();
  });

  it('understands kind names and synonyms', () => {
    expect(readSourceKind('Journal article')).toBe('article');
    expect(readSourceKind('Statistics and datasets')).toBe('statistics');
    expect(readSourceKind('book-chapter')).toBe('chapter');
    expect(readSourceKind('datasets')).toBe('statistics');
    expect(readSourceKind('novel')).toBeNull();
  });

  it('refuses bad values in strict mode and repairs them in lenient mode', () => {
    expect(() => cleanSourceFields({ year: 'soon' })).toThrow(SourceError);
    expect(() => cleanSourceFields({ title: 'x'.repeat(501) })).toThrow(/too long/);
    expect(() => cleanSourceFields({ visibility: 'public' })).toThrow(/visibility/);
    const warnings: string[] = [];
    const f = cleanSourceFields({ year: 'soon', title: 'x'.repeat(600), kind: 'novel' }, { lenient: true, warn: (m) => warnings.push(m) });
    expect(f.title).toHaveLength(500);
    expect(f).not.toHaveProperty('year');
    expect(warnings).toHaveLength(3);
  });

  it('splits authors and tags, and normalizes identifiers and dates', () => {
    const f = cleanSourceFields({
      authors: 'Arendt, Hannah; Shklar, Judith', tags: '#war, memory, War', doi: 'doi: 10.1/x', isbn: 'ISBN 978-2-07',
      accessed: '2026-11-03T10:00:00Z', title: '  A   title \n split  ',
    });
    expect(f).toMatchObject({
      authors: ['Arendt, Hannah', 'Shklar, Judith'], tags: ['war', 'memory'], doi: '10.1/x', isbn: '978-2-07', accessed: '2026-11-03', title: 'A title split',
    });
  });

  it('guesses the kind when none is given, and trusts a kind that is', () => {
    expect(completeSource({ title: 'T', url: 'https://vimeo.com/1' })).toMatchObject({ kind: 'video', kindUnsure: false });
    expect(completeSource({ title: 'T' })).toMatchObject({ kind: 'other', kindUnsure: true });
    expect(completeSource({ title: 'T', kind: 'journal article' })).toMatchObject({ kind: 'article', kindUnsure: false });
    expect(completeSource({ title: 'T' }, { fileName: 'a.png', mime: 'image/png' })).toMatchObject({ kind: 'image', kindUnsure: false });
  });

  it('writes a short citation line', () => {
    expect(citationMeta({ authors: ['Arendt, Hannah', 'Shklar, Judith'], year: 1963, publishedIn: 'The New Yorker', publisher: '', pages: '40-48' }))
      .toBe('Arendt and Shklar · 1963 · The New Yorker · pp. 40-48');
    expect(citationMeta({ authors: ['A B', 'C D', 'E F', 'G H'], year: null, publishedIn: '', publisher: 'Gallimard', pages: '' }))
      .toBe('B et al. · Gallimard');
  });
});

describe('documents', () => {
  it('accepts documents by type or, when the browser does not say, by extension', () => {
    expect(documentType('application/pdf', 'a.pdf')).toBe('application/pdf');
    expect(documentType('', 'notes.md')).toBe('text/markdown');
    expect(documentType('application/octet-stream', 'Report.DOCX')).toBe('application/vnd.openxmlformats-officedocument.wordprocessingml.document');
    expect(documentType('audio/x-m4a', 'a.m4a')).toBe('audio/mp4');
  });

  it('refuses what can carry scripts, whatever the name says', () => {
    expect(documentType('text/html', 'page.pdf')).toBeNull();
    expect(documentType('image/svg+xml', 'logo.png')).toBeNull();
    expect(documentType('', 'page.html')).toBeNull();
    expect(documentType('', 'noextension')).toBeNull();
  });

  it('makes a title from a file name', () => {
    expect(titleFromFileName('Smith_2019_final.pdf')).toBe('Smith 2019 final');
  });
});
