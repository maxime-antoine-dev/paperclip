import { randomBytes } from 'node:crypto';
import fsp from 'node:fs/promises';
import path from 'node:path';
import { Inject, Injectable } from '@nestjs/common';
import { DOCUMENT_TYPES, documentType } from '@paperclip/core/sources';
import { ApiError } from '../common/api-error';
import type { FileDownload } from '../common/file-download';
import { sha256 } from '../common/ids';
import type { UploadedFileData } from '../common/uploads/file-upload.interceptor';
import { CONFIG, type Config } from '../config/config';
import type { SourceEntity } from './entities/source.entity';
import type { StoredFile } from './source-library.service';

export type DocumentUpload = StoredFile & { data: Buffer };

const SAFE_SEGMENT = /^[\w-]+$/;
const mb = (bytes: number) => Math.round(bytes / 1048576);

/** The documents of the library, on disk under DATA_DIR/sources/<owner id>/<source id>. */
@Injectable()
export class SourceDocumentsService {
  private readonly dir: string;
  /** One change at a time per document: two swaps that overlap would put back each other's files. */
  private readonly queues = new Map<string, Promise<unknown>>();

  constructor(@Inject(CONFIG) private readonly config: Config) {
    this.dir = path.join(config.dataDir, 'sources');
  }

  path(ownerId: string, sourceId: string): string {
    if (!SAFE_SEGMENT.test(ownerId) || !SAFE_SEGMENT.test(sourceId)) throw new Error('Unsafe document path.');
    return path.join(this.dir, ownerId, sourceId);
  }

  /** Checks an uploaded document: a kind the library stores, within the size limit. */
  read(file: UploadedFileData): DocumentUpload {
    const mime = documentType(file.mimetype, file.originalname);
    if (!mime) {
      throw new ApiError(
        'UNSUPPORTED_FILE',
        'This kind of file cannot be stored. Use a PDF, an image, a Word or OpenDocument file, text, CSV, a spreadsheet, an EPUB or an audio file.',
      );
    }
    if (file.size > this.config.maxDocumentBytes) throw new ApiError('TOO_LARGE', `Documents are limited to ${mb(this.config.maxDocumentBytes)} MB.`);
    const data = file.buffer;
    const name = (file.originalname || 'document').normalize('NFC').replace(/[^\p{L}\p{N}._\- ()]+/gu, '_').slice(0, 200);
    return { data, name, mime, size: data.length, hash: sha256(data) };
  }

  async save(ownerId: string, sourceId: string, up: DocumentUpload): Promise<void> {
    await fsp.mkdir(path.join(this.dir, ownerId), { recursive: true });
    await fsp.writeFile(this.path(ownerId, sourceId), up.data);
  }

  async remove(ownerId: string, sourceId: string): Promise<void> {
    const target = this.path(ownerId, sourceId);
    await this.oneAtATime(target, () => fsp.rm(target, { force: true }));
  }

  /**
   * Puts a new document in place of a source's current one (or as its first), then runs
   * `write`, the database write. If `write` fails, the previous document is put back, so
   * the row and the file never disagree. The swap is two renames on one disk; the old file
   * is deleted only once the row says it is gone.
   */
  async replace<T>(ownerId: string, sourceId: string, up: DocumentUpload, write: () => Promise<T>): Promise<T> {
    const target = this.path(ownerId, sourceId);
    return this.oneAtATime(target, () => this.swap(target, up, write));
  }

  /** Takes a source's document away, then runs `write`; puts it back if `write` fails. */
  async detach<T>(ownerId: string, sourceId: string, write: () => Promise<T>): Promise<T> {
    const target = this.path(ownerId, sourceId);
    return this.oneAtATime(target, async () => this.settle(target, await this.setAside(target), write, false));
  }

  /**
   * Runs `run` once every earlier change to the same document has finished. The queue is in
   * memory, which is enough: one API process owns DATA_DIR.
   */
  private async oneAtATime<T>(key: string, run: () => Promise<T>): Promise<T> {
    const mine = (this.queues.get(key) ?? Promise.resolve()).then(run);
    const tail = mine.catch(() => undefined);
    this.queues.set(key, tail);
    try {
      return await mine;
    } finally {
      if (this.queues.get(key) === tail) this.queues.delete(key);
    }
  }

  private async swap<T>(target: string, up: DocumentUpload, write: () => Promise<T>): Promise<T> {
    await fsp.mkdir(path.dirname(target), { recursive: true });
    const incoming = `${target}.incoming-${randomBytes(6).toString('hex')}`;
    await fsp.writeFile(incoming, up.data);
    let previous: string | null = null;
    try {
      previous = await this.setAside(target);
      await fsp.rename(incoming, target);
    } catch (e) {
      await fsp.rm(incoming, { force: true });
      if (previous) await fsp.rename(previous, target);
      throw e;
    }
    return this.settle(target, previous, write, true);
  }

  /** Renames the current document out of the way; null when there is none. */
  private async setAside(target: string): Promise<string | null> {
    const aside = `${target}.previous-${randomBytes(6).toString('hex')}`;
    try {
      await fsp.rename(target, aside);
      return aside;
    } catch (e) {
      if ((e as NodeJS.ErrnoException).code === 'ENOENT') return null;
      throw e;
    }
  }

  private async settle<T>(target: string, previous: string | null, write: () => Promise<T>, placed: boolean): Promise<T> {
    let result: T;
    try {
      result = await write();
    } catch (e) {
      if (previous) await fsp.rename(previous, target);
      else if (placed) await fsp.rm(target, { force: true });
      throw e;
    }
    if (previous) await fsp.rm(previous, { force: true });
    return result;
  }

  /** Every document of an account, when the account goes. */
  async removeLibrary(ownerId: string): Promise<void> {
    if (!SAFE_SEGMENT.test(ownerId)) throw new Error('Unsafe document path.');
    await fsp.rm(path.join(this.dir, ownerId), { recursive: true, force: true });
  }

  /**
   * The document of a source, for download. It can be replaced at the same address, so
   * browsers revalidate, cheaply, by its hash.
   */
  async download(row: SourceEntity, ifNoneMatch: string | undefined): Promise<FileDownload> {
    if (!row.fileName || !row.fileMime) throw new ApiError('NOT_FOUND', 'This source has no document.');
    const etag = `"${row.fileHash}"`;
    const cache = { ETag: etag, 'Cache-Control': 'private, no-cache' };
    if (ifNoneMatch === etag) return { status: 304, headers: cache, body: null };
    const data = await fsp.readFile(this.path(row.ownerId, row.id)).catch(() => null);
    if (!data) throw new ApiError('NOT_FOUND', 'The document is missing on the server.');
    const inline = DOCUMENT_TYPES[row.fileMime]?.inline ?? false;
    const ascii = row.fileName.replace(/[^\x20-\x7e]|["\\]/g, '_');
    return {
      status: 200,
      headers: {
        ...cache,
        'Content-Type': row.fileMime,
        'Content-Disposition': `${inline ? 'inline' : 'attachment'}; filename="${ascii}"; filename*=UTF-8''${encodeURIComponent(row.fileName)}`,
      },
      body: data,
    };
  }
}
