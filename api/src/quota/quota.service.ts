import { Inject, Injectable } from '@nestjs/common';
import { DataSource } from 'typeorm';
import { ApiError } from '../common/api-error';
import { CONFIG, type Config } from '../config/config';

/** What an account stores, in bytes. */
export type StorageUse = { images: number; documents: number; boards: number; publications: number; total: number };

/** How a place is counted: by the owner of the project it belongs to, or of the library. */
const PARTS = {
  // Capsule images of the projects the account owns.
  images: `select p.owner_id as owner, sum(u.size) as bytes from upload u join project p on p.id = u.project_id
           where p.deleted_at is null and p.owner_id in (?) group by p.owner_id`,
  // Documents of its library.
  documents: `select owner_id as owner, sum(file_size) as bytes from source where file_size is not null and owner_id in (?) group by owner_id`,
  // Its boards, and their history (every change is kept).
  boards: `select owner_id as owner, sum(length(cast(state as blob))) as bytes from project where deleted_at is null and owner_id in (?) group by owner_id`,
  history: `select p.owner_id as owner, sum(length(cast(o.op as blob))) as bytes from op_log o join project p on p.id = o.project_id
            where p.deleted_at is null and p.owner_id in (?) group by p.owner_id`,
  // Its published pieces: the snapshot and its files (pictures and charts' stills).
  publications: `select p.owner_id as owner, sum(coalesce(length(cast(pb.snapshot as blob)), 0) + pb.files_size) as bytes
                 from publication pb join project p on p.id = pb.project_id where p.deleted_at is null and p.owner_id in (?) group by p.owner_id`,
} as const;

/** Where each part is added up: a board's history counts with the board. */
const INTO = { images: 'images', documents: 'documents', boards: 'boards', history: 'boards', publications: 'publications' } as const;

const NONE: StorageUse = { images: 0, documents: 0, boards: 0, publications: 0, total: 0 };
const mb = (bytes: number) => Math.max(1, Math.round(bytes / 1048576)).toLocaleString('en');

/**
 * The storage quota of each account (lot 7, QUOTA_MB). It counts what the account owns,
 * by `owner_id`: a project's images and history follow it to a new owner. Deleted projects
 * are not counted (nobody can open them; `npm run purge` removes them). Checked before
 * anything new is stored, never on edits to what exists.
 */
@Injectable()
export class QuotaService {
  constructor(
    @Inject(CONFIG) private readonly config: Config,
    private readonly dataSource: DataSource,
  ) {}

  /** The account's quota in bytes, or null for none. */
  get quota(): number | null {
    return this.config.quotaBytes;
  }

  async usage(userId: string): Promise<StorageUse> {
    return (await this.usageOf([userId])).get(userId) ?? { ...NONE };
  }

  /** The storage of several accounts at once (the admin page), in chunks under SQLite's parameter limit. */
  async usageOf(userIds: string[]): Promise<Map<string, StorageUse>> {
    const out = new Map<string, StorageUse>(userIds.map((id) => [id, { ...NONE }]));
    for (let i = 0; i < userIds.length; i += 500) {
      const ids = userIds.slice(i, i + 500);
      const marks = ids.map(() => '?').join(',');
      for (const [part, sql] of Object.entries(PARTS)) {
        const rows = await this.dataSource.query<{ owner: string; bytes: number | null }[]>(sql.replace('(?)', `(${marks})`), ids);
        for (const r of rows) {
          const use = out.get(r.owner);
          if (!use) continue;
          use[INTO[part as keyof typeof PARTS]] += r.bytes ?? 0;
          use.total += r.bytes ?? 0;
        }
      }
    }
    return out;
  }

  /**
   * Refuses to store `adding` more bytes for this account when it would go over its quota.
   * `owner` says whose storage it is: the person asking, or the project's owner (an editor
   * adding an image to someone else's project).
   */
  async check(ownerId: string, adding: number, owner: 'yours' | 'project'): Promise<void> {
    const quota = this.config.quotaBytes;
    if (quota === null) return;
    const { total } = await this.usage(ownerId);
    if (total + adding <= quota) return;
    throw new ApiError('QUOTA_EXCEEDED', owner === 'yours'
      ? `Your storage is full (${mb(total)} of ${mb(quota)} MB). Remove images, documents or projects you no longer need.`
      : `The owner of this project has used all their storage (${mb(quota)} MB).`);
  }
}
