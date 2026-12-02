import fsp from 'node:fs/promises';
import path from 'node:path';
import { Inject } from '@nestjs/common';
import { CommandHandler, type ICommandHandler } from '@nestjs/cqrs';
import { DataSource } from 'typeorm';
import { CONFIG, type Config } from '../../../config/config';
import { QuotaService } from '../../../quota/quota.service';
import { PurgeDeletedProjectsCommand } from './purge-deleted-projects.command';

export type Purged = { projects: number; folders: number };

/**
 * One project at a time, each in its own transaction, so the API keeps working while it
 * runs. The rows go first and the files after, outside the transaction. Files left behind
 * by a purge cut short (or by anything else) are swept at the end: a folder of images or of
 * a published page whose row is gone.
 */
@CommandHandler(PurgeDeletedProjectsCommand)
export class PurgeDeletedProjectsHandler implements ICommandHandler<PurgeDeletedProjectsCommand, Purged> {
  constructor(
    @Inject(CONFIG) private readonly config: Config,
    private readonly dataSource: DataSource,
    private readonly quota: QuotaService,
  ) {}

  async execute({ days, now, ownerId }: PurgeDeletedProjectsCommand): Promise<Purged> {
    const before = new Date(now.getTime() - days * 86_400_000).toISOString();
    const due = await this.dataSource.query<{ id: string; owner_id: string }[]>(
      `select id, owner_id from project where deleted_at is not null and deleted_at <= ?${ownerId ? ' and owner_id = ?' : ''} order by deleted_at, id`,
      ownerId ? [before, ownerId] : [before]);
    let projects = 0;
    for (const { id, owner_id: owner } of due) {
      const pages = await this.dataSource.query<{ id: string }[]>('select id from publication where project_id = ?', [id]);
      // Guarded: a project brought back meanwhile (by hand, in the database) stays.
      const gone = await this.dataSource.transaction(async (m) => {
        const r = await m.createQueryBuilder().delete().from('project')
          .where('id = :id and owner_id = :owner and deleted_at is not null and deleted_at <= :before', { id, owner, before }).execute();
        return (r.affected ?? 0) > 0;
      });
      if (!gone) continue;
      projects += 1;
      await fsp.rm(path.join(this.config.dataDir, 'uploads', id), { recursive: true, force: true });
      for (const page of pages) await fsp.rm(path.join(this.config.dataDir, 'published', page.id), { recursive: true, force: true });
      this.quota.forget(owner);
    }
    // One owner's purge leaves the sweep of every folder to `npm run purge`.
    if (ownerId) return { projects, folders: 0 };
    const folders = await this.sweep('uploads', 'select 1 from project where id = ?') + await this.sweep('published', 'select 1 from publication where id = ?');
    return { projects, folders };
  }

  /**
   * Removes the folders of DATA_DIR/<folder> whose row no longer exists. A first publish
   * writes its files before its row, so folders changed in the last hour are left alone.
   */
  private async sweep(folder: string, exists: string): Promise<number> {
    const dir = path.join(this.config.dataDir, folder);
    const names = await fsp.readdir(dir).catch(() => [] as string[]);
    let removed = 0;
    for (const name of names) {
      const st = await fsp.stat(path.join(dir, name)).catch(() => null);
      if (!st?.isDirectory() || Date.now() - st.mtimeMs < 3_600_000) continue;
      if ((await this.dataSource.query<unknown[]>(exists, [name])).length) continue;
      await fsp.rm(path.join(dir, name), { recursive: true, force: true });
      removed += 1;
    }
    return removed;
  }
}
