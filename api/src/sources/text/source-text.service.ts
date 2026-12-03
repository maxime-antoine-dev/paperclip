import fsp from 'node:fs/promises';
import { Injectable, Logger } from '@nestjs/common';
import { DataSource } from 'typeorm';
import { nowIso } from '../../common/ids';
import { SourceEntity } from '../entities/source.entity';
import { SourceTextEntity } from '../entities/source-text.entity';
import { SourceDocumentsService } from '../source-documents.service';
import { readApart } from './read-apart';
import type { TextUnit } from './read-text';
import type { SourceTextView, TextHit } from './source-text.types';

export type { SourceTextView, TextHit } from './source-text.types';

/** Pages put in the index per statement. */
const CHUNK = 100;

/** The words of a search as an FTS5 query: each must be there, as a word or the start of one. */
export function ftsQuery(q: string): string | null {
  const words = q.normalize('NFC').split(/[^\p{L}\p{N}]+/u).filter((w) => w.length >= 2).slice(0, 12);
  return words.length ? words.map((w) => `"${w}"*`).join(' ') : null;
}

/**
 * The text of the library's documents (lot 33). A document is read after it is stored or
 * replaced, one at a time in the background (`schedule`), outside any transaction; the text
 * and its index rows are then written in one. A document replaced while it was read is
 * left to the read that its replacement scheduled.
 */
@Injectable()
export class SourceTextService {
  private readonly logger = new Logger('sources');
  private chain: Promise<void> = Promise.resolve();
  private readonly queued = new Map<string, Promise<void>>();

  constructor(
    private readonly dataSource: DataSource,
    private readonly documents: SourceDocumentsService,
  ) {}

  /**
   * Reads a source's document after the ones already waiting; resolves once it is read
   * (never rejects). A read waiting its turn is shared; one already running is not, since
   * the document may have changed under it: a new one is queued after it.
   */
  schedule(sourceId: string): Promise<void> {
    const waiting = this.queued.get(sourceId);
    if (waiting) return waiting;
    const job = this.chain
      .then(() => {
        this.queued.delete(sourceId);
        return this.read(sourceId);
      })
      .catch((e: unknown) => this.logger.warn(`The text of source ${sourceId} could not be kept: ${e instanceof Error ? e.message : String(e)}`));
    this.queued.set(sourceId, job);
    this.chain = job;
    return job;
  }

  /** Once every read scheduled so far is done (tests, the `sources:text` command). */
  idle(): Promise<void> {
    return this.chain;
  }

  /** Where a source's text stands, without reading anything. */
  async view(row: SourceEntity): Promise<SourceTextView> {
    if (!row.fileHash) return { status: 'none', reason: 'No document is attached.', unit: 'page', pages: 0, chars: 0 };
    const t = await this.dataSource.manager.findOneBy(SourceTextEntity, { sourceId: row.id });
    if (!t || t.fileHash !== row.fileHash) return { status: 'reading', reason: 'Its text has not been read yet.', unit: 'page', pages: 0, chars: 0 };
    return { status: t.status, reason: t.reason, unit: t.unit, pages: t.status === 'ok' ? (JSON.parse(t.pages) as string[]).length : 0, chars: t.chars };
  }

  /** A source's pages, when its current document was read. */
  async pages(row: SourceEntity): Promise<{ unit: TextUnit; pages: string[] } | null> {
    const t = await this.dataSource.manager.findOneBy(SourceTextEntity, { sourceId: row.id });
    return t && t.status === 'ok' && t.fileHash === row.fileHash ? { unit: t.unit, pages: JSON.parse(t.pages) as string[] } : null;
  }

  /**
   * Passages holding every word, in an owner's documents (one source's with `sourceId`),
   * best first; one per source unless `perSource` says more.
   */
  async search(ownerId: string, q: string, opts: { sourceId?: string; limit?: number; perSource?: number } = {}): Promise<TextHit[]> {
    const match = ftsQuery(q);
    if (!match) return [];
    const limit = opts.limit ?? 20;
    const rows = await this.dataSource.query<{ source_id: string; page: number; unit: TextUnit; passage: string }[]>(
      `select i.source_id, i.page, t.unit, snippet(source_text_index, 0, char(2), char(3), '…', 24) as passage
       from source_text_index i join source_text t on t.source_id = i.source_id
         join source s on s.id = t.source_id and s.file_hash = t.file_hash
       where source_text_index match ? and i.owner_id = ?${opts.sourceId ? ' and i.source_id = ?' : ''}
       order by bm25(source_text_index) limit ?`,
      [match, ownerId, ...(opts.sourceId ? [opts.sourceId] : []), limit * (opts.perSource ? 1 : 10)],
    );
    const per = new Map<string, number>();
    const hits: TextHit[] = [];
    for (const r of rows) {
      const n = per.get(r.source_id) ?? 0;
      if (n >= (opts.perSource ?? 1)) continue;
      per.set(r.source_id, n + 1);
      hits.push({ sourceId: r.source_id, page: Number(r.page), unit: r.unit, passage: r.passage });
      if (hits.length === limit) break;
    }
    return hits;
  }

  private async read(sourceId: string): Promise<void> {
    const row = await this.dataSource.manager.findOneBy(SourceEntity, { id: sourceId });
    if (!row?.fileHash || !row.fileMime) {
      await this.dataSource.transaction((m) => m.delete(SourceTextEntity, { sourceId }));
      return;
    }
    const have = await this.dataSource.manager.findOneBy(SourceTextEntity, { sourceId });
    if (have?.fileHash === row.fileHash) return;
    let data: Buffer | null = null;
    try {
      data = await fsp.readFile(this.documents.path(row.ownerId, row.id));
    } catch (e) {
      if ((e as NodeJS.ErrnoException).code !== 'ENOENT') throw e;
    }
    const r = data ? await readApart(data, row.fileMime) : { status: 'failed' as const, reason: 'The document is missing on the server.' };
    const pages = r.status === 'ok' ? r.pages : [];
    await this.dataSource.transaction(async (m) => {
      const now = await m.findOneBy(SourceEntity, { id: sourceId });
      if (now?.fileHash !== row.fileHash) return;
      // The trigger takes the old pages out of the index.
      await m.delete(SourceTextEntity, { sourceId });
      await m.insert(SourceTextEntity, {
        sourceId, ownerId: row.ownerId, fileHash: row.fileHash!, status: r.status, reason: r.status === 'ok' ? '' : r.reason,
        unit: r.status === 'ok' ? r.unit : 'page', pages: JSON.stringify(pages), chars: pages.reduce((n, p) => n + p.length, 0), readAt: nowIso(),
      });
      const indexed = pages.map((body, i) => ({ body, page: i + 1 })).filter((p) => p.body.trim());
      for (let i = 0; i < indexed.length; i += CHUNK) {
        const part = indexed.slice(i, i + CHUNK);
        await m.query(
          `insert into source_text_index (body, source_id, owner_id, page) values ${part.map(() => '(?, ?, ?, ?)').join(', ')}`,
          part.flatMap((p) => [p.body, sourceId, row.ownerId, p.page]),
        );
      }
    });
  }
}
