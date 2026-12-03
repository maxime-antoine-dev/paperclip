// Lot 33: the text of the library's documents, read when they are stored, searched in the
// library, gone with the document.

import { strToU8, zipSync } from 'fflate';
import { beforeAll, describe, expect, it } from 'vitest';
import { CommandBus } from '@nestjs/cqrs';
import { DataSource } from 'typeorm';
import { ReadAllSourceTextsCommand } from '../src/sources/commands/read-all-source-texts/read-all-source-texts.command';
import { readText } from '../src/sources/text/read-text';
import { ftsQuery, SourceTextService } from '../src/sources/text/source-text.service';
import { APP, setup } from './harness';
import { pdfOf } from './pdf';

const DOCX = 'application/vnd.openxmlformats-officedocument.wordprocessingml.document';

describe('reading a document\'s text (lot 33)', () => {
  it('reads a PDF page by page', async () => {
    expect(await readText(pdfOf(['Women in chess clubs', 'Elo ratings (by gender)']), 'application/pdf'))
      .toEqual({ status: 'ok', unit: 'page', pages: ['Women in chess clubs', 'Elo ratings (by gender)'] });
  });

  it('reads Word, OpenDocument, EPUB and text, and says why it reads nothing else', async () => {
    const docx = zipSync({ 'word/document.xml': strToU8('<w:document><w:body><w:p><w:r><w:t>Judit</w:t></w:r><w:r><w:t xml:space="preserve"> Polgár &amp; co</w:t></w:r></w:p><w:p><w:r><w:t>Second</w:t><w:tab/><w:t>para</w:t></w:r></w:p></w:body></w:document>') });
    expect(await readText(docx, DOCX)).toEqual({ status: 'ok', unit: 'part', pages: ['Judit Polgár & co\n\nSecond para'] });
    const odt = zipSync({ 'content.xml': strToU8('<office:document-content><office:body><text:h>Title</text:h><text:p>One<text:s text:c="2"/>two</text:p></office:body></office:document-content>') });
    expect(await readText(odt, 'application/vnd.oasis.opendocument.text')).toEqual({ status: 'ok', unit: 'part', pages: ['Title\n\nOne two'] });
    const epub = zipSync({
      'META-INF/container.xml': strToU8('<container><rootfiles><rootfile full-path="OEBPS/book.opf"/></rootfiles></container>'),
      'OEBPS/book.opf': strToU8('<package><manifest><item id="a" href="one.xhtml"/><item id="b" href="two.xhtml"/></manifest><spine><itemref idref="b"/><itemref idref="a"/></spine></package>'),
      'OEBPS/one.xhtml': strToU8('<html><head><title>x</title></head><body><p>First chapter&#8217;s words</p></body></html>'),
      'OEBPS/two.xhtml': strToU8('<html><body><h1>Opening</h1><p>Read first.</p></body></html>'),
    });
    expect(await readText(epub, 'application/epub+zip')).toEqual({ status: 'ok', unit: 'chapter', pages: ['Opening\n\nRead first.', 'First chapter’s words'] });
    expect(await readText(Buffer.from('  A plain   note.\r\n\r\n\r\nMore.  '), 'text/plain')).toEqual({ status: 'ok', unit: 'part', pages: ['A plain note.\n\nMore.'] });
    expect(await readText(Buffer.from('x'), 'image/png')).toEqual({ status: 'unsupported', reason: 'A picture holds no text to read.' });
    expect(await readText(Buffer.from('a,b'), 'text/csv')).toMatchObject({ status: 'unsupported', reason: 'A table: read_dataset reads it.' });
    expect(await readText(Buffer.from('not a zip'), DOCX)).toMatchObject({ status: 'failed' });
    expect(await readText(pdfOf(['']), 'application/pdf')).toMatchObject({ status: 'empty', reason: expect.stringContaining('a scan') });
  });

  it('searches every word, or the start of one, whatever its accents', () => {
    expect(ftsQuery('Élo, "ratings"')).toBe('"Élo"* "ratings"*');
    expect(ftsQuery(' ? ')).toBeNull();
  });
});

describe('the text of the library\'s documents (lot 33)', () => {
  let t: Awaited<ReturnType<typeof setup>>;
  let ann = '';
  let bob = '';

  async function upload(cookie: string, data: Buffer, name: string, mime: string, url = '/api/sources', method = 'POST') {
    const body = new FormData();
    body.append('file', new File([new Uint8Array(data)], name, { type: mime }));
    if (method === 'POST') body.append('source', JSON.stringify({ title: name }));
    const res = await t.request(url, { method, headers: { origin: APP, cookie }, body });
    return (await res.json()) as { source: { id: string } };
  }
  const idle = () => t.get(SourceTextService).idle();

  beforeAll(async () => {
    t = await setup();
    ann = (await t.signUp('ann@example.com', 'Ann')).cookie;
    bob = (await t.signUp('bob@example.com', 'Bob')).cookie;
  });

  it('reads a document when it is stored, finds its words with their page, and forgets them with it', async () => {
    const sid = (await upload(ann, pdfOf(['Chess clubs in France', 'Women were 17 percent of licensed players']), 'ffe.pdf', 'application/pdf')).source.id;
    await idle();
    expect((await t.call('GET', `/api/sources/${sid}/text`, { cookie: ann })).json).toEqual({ status: 'ok', reason: '', unit: 'page', pages: 2, chars: 62 });
    expect((await t.call('GET', `/api/sources/${sid}/text`, { cookie: bob })).status).toBe(404);
    const hits = (await t.call('GET', '/api/sources/text-search?q=licensed%20women', { cookie: ann })).json.hits;
    expect(hits).toEqual([{ sourceId: sid, page: 2, unit: 'page', passage: '\u0002Women\u0003 were 17 percent of \u0002licensed\u0003 players' }]);
    expect((await t.call('GET', '/api/sources/text-search?q=licensed', { cookie: bob })).json.hits).toEqual([]);

    // Replaced: the new document's words, not the old one's.
    await upload(ann, Buffer.from('Grandmasters by country.'), 'note.txt', 'text/plain', `/api/sources/${sid}/file`, 'PUT');
    await idle();
    expect((await t.call('GET', '/api/sources/text-search?q=licensed', { cookie: ann })).json.hits).toEqual([]);
    expect((await t.call('GET', '/api/sources/text-search?q=grandmasters', { cookie: ann })).json.hits).toHaveLength(1);
    // Removed: nothing left to find.
    await t.call('DELETE', `/api/sources/${sid}/file`, { cookie: ann });
    await idle();
    expect((await t.call('GET', '/api/sources/text-search?q=grandmasters', { cookie: ann })).json.hits).toEqual([]);
    expect((await t.call('GET', `/api/sources/${sid}/text`, { cookie: ann })).json.status).toBe('none');
    expect(t.sql('select count(*) from source_text_index')).toBe(0);
  });

  it('reads a document replaced while the first one is being read, and searches only the current one', async () => {
    const sid = (await upload(ann, pdfOf(['Openings of the old book']), 'old.pdf', 'application/pdf')).source.id;
    // Replaced at once, without waiting for the first read.
    await upload(ann, Buffer.from('Endgames of the new book.'), 'new.txt', 'text/plain', `/api/sources/${sid}/file`, 'PUT');
    await idle();
    expect((await t.call('GET', `/api/sources/${sid}/text`, { cookie: ann })).json).toMatchObject({ status: 'ok', unit: 'part' });
    expect((await t.call('GET', '/api/sources/text-search?q=endgames', { cookie: ann })).json.hits).toHaveLength(1);
    expect((await t.call('GET', '/api/sources/text-search?q=openings', { cookie: ann })).json.hits).toEqual([]);
  });

  it('reads documents stored before lot 33 on demand, or all at once with sources:text', async () => {
    const a = (await upload(ann, pdfOf(['Old document one']), 'a.pdf', 'application/pdf')).source.id;
    const b = (await upload(ann, pdfOf(['Old document two']), 'b.pdf', 'application/pdf')).source.id;
    await idle();
    // As if stored before lot 33: no text yet.
    await t.get(DataSource).transaction((m) => m.query('delete from source_text'));
    expect((await t.call('GET', `/api/sources/${a}/text`, { cookie: ann })).json.status).toBe('reading');
    expect((await t.call('POST', `/api/sources/${a}/text`, { cookie: ann })).json).toMatchObject({ status: 'ok', pages: 1 });
    // b, and the text file of the test before: every document whose text is not read.
    expect(await t.get(CommandBus).execute(new ReadAllSourceTextsCommand())).toEqual({ read: 2, withText: 2 });
    expect((await t.call('GET', `/api/sources/${b}/text`, { cookie: ann })).json.status).toBe('ok');
    // A deleted source takes its text and its pages in the index.
    await t.call('DELETE', `/api/sources/${b}`, { cookie: ann });
    expect(t.sql('select count(*) from source_text_index where source_id = ?', b)).toBe(0);
  });
});
