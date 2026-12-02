import fsp from 'node:fs/promises';
import path from 'node:path';
import { Inject, Injectable } from '@nestjs/common';
import { CONFIG, type Config } from '../config/config';

/** A file of a publication: a chart's still picture or a copied upload. */
export const FILE_NAME = /^(chart|img)-\d{1,4}\.(png|jpg|gif|webp|avif)$/;

export const FILE_TYPES: Record<string, string> = {
  png: 'image/png', jpg: 'image/jpeg', gif: 'image/gif', webp: 'image/webp', avif: 'image/avif',
};

/**
 * The files of published pieces, under DATA_DIR/published/<id>/<version>/. Each publish
 * writes a new version's folder before its row is saved, and the folders older than the
 * one before go once it is; a publish that fails takes its folder with it.
 */
@Injectable()
export class PublicationFilesService {
  constructor(@Inject(CONFIG) private readonly config: Config) {}

  private folder(id: string, version?: number): string {
    const base = path.join(this.config.dataDir, 'published', id);
    return version == null ? base : path.join(base, String(version));
  }

  async write(id: string, version: number, files: ReadonlyMap<string, Buffer>): Promise<void> {
    const dir = this.folder(id, version);
    await fsp.rm(dir, { recursive: true, force: true });
    await fsp.mkdir(dir, { recursive: true });
    for (const [name, bytes] of files) await fsp.writeFile(path.join(dir, name), bytes);
  }

  read(id: string, version: number, name: string): Promise<Buffer | null> {
    if (!FILE_NAME.test(name)) return Promise.resolve(null);
    return fsp.readFile(path.join(this.folder(id, version), name)).catch(() => null);
  }

  /** Removes every version's folder but `version` and the one before (pages still open). */
  async keepLatest(id: string, version: number): Promise<void> {
    const names = await fsp.readdir(this.folder(id)).catch(() => [] as string[]);
    const keep = new Set([String(version), String(version - 1)]);
    await Promise.all(names.filter((n) => !keep.has(n)).map((n) => fsp.rm(path.join(this.folder(id), n), { recursive: true, force: true })));
  }

  removeVersion(id: string, version: number): Promise<void> {
    return fsp.rm(this.folder(id, version), { recursive: true, force: true });
  }

  remove(id: string): Promise<void> {
    return fsp.rm(this.folder(id), { recursive: true, force: true });
  }
}
