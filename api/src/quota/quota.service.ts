import { Inject, Injectable } from '@nestjs/common';
import { DataSource, type EntityManager } from 'typeorm';
import { ApiError } from '../common/api-error';
import { CONFIG, type Config } from '../config/config';

/**
 * What an account stores, in bytes. `deleted` is the part of the total held by its deleted
 * projects, counted until the purge removes them (lot 12), and `deletedProjects` their number.
 */
export type StorageUse = {
  images: number;
  documents: number;
  boards: number;
  publications: number;
  total: number;
  deleted: number;
  deletedProjects: number;
};

/** The text of a source entry: what a library holds besides its documents. */
const SOURCE_TEXT = ['title', 'authors', 'published_in', 'publisher', 'doi', 'isbn', 'url', 'accessed', 'pages', 'tags', 'note', 'to_check']
  .map((c) => `length(cast(${c} as blob))`).join(' + ');

/**
 * How a place is counted: by the owner of the project it belongs to, or of the library.
 * Every part says whether it is in a deleted project (`gone`), which still counts.
 */
const PARTS = {
  // Capsule images of the projects the account owns.
  images: `select p.owner_id as owner, p.deleted_at is not null as gone, sum(u.size) as bytes from upload u join project p on p.id = u.project_id
           where p.owner_id in (?) group by p.owner_id, gone`,
  // Documents of its library, and its entries' text (lot 12).
  files: `select owner_id as owner, 0 as gone, sum(file_size) as bytes from source where file_size is not null and owner_id in (?) group by owner_id`,
  entries: `select owner_id as owner, 0 as gone, sum(${SOURCE_TEXT}) as bytes from source where owner_id in (?) group by owner_id`,
  // Its boards, and their history (every change is kept).
  boards: `select owner_id as owner, deleted_at is not null as gone, sum(length(cast(state as blob))) as bytes from project where owner_id in (?) group by owner_id, gone`,
  history: `select p.owner_id as owner, p.deleted_at is not null as gone, sum(length(cast(o.op as blob))) as bytes from op_log o join project p on p.id = o.project_id
            where p.owner_id in (?) group by p.owner_id, gone`,
  // Comments and AI chats on its projects, whoever wrote them (lot 12).
  comments: `select p.owner_id as owner, p.deleted_at is not null as gone, sum(length(cast(c.body as blob))) as bytes from comment c join project p on p.id = c.project_id
             where p.owner_id in (?) group by p.owner_id, gone`,
  chat: `select p.owner_id as owner, p.deleted_at is not null as gone, sum(length(cast(m.text as blob))) as bytes from ai_message m join project p on p.id = m.project_id
         where p.owner_id in (?) group by p.owner_id, gone`,
  proposals: `select p.owner_id as owner, p.deleted_at is not null as gone,
                sum(length(cast(a.summary as blob)) + length(cast(a.ops as blob)) + length(cast(a.lines as blob))) as bytes
              from ai_proposal a join project p on p.id = a.project_id where p.owner_id in (?) group by p.owner_id, gone`,
  // Its published pieces: the snapshot and its files (pictures and charts' stills).
  publications: `select p.owner_id as owner, p.deleted_at is not null as gone, sum(coalesce(length(cast(pb.snapshot as blob)), 0) + pb.files_size) as bytes
                 from publication pb join project p on p.id = pb.project_id where p.owner_id in (?) group by p.owner_id, gone`,
} as const;

/** Where each part is added up: a board's history, comments and chats count with the board. */
const INTO = {
  images: 'images', files: 'documents', entries: 'documents', boards: 'boards', history: 'boards', comments: 'boards', chat: 'boards',
  proposals: 'boards', publications: 'publications',
} as const;

type Part = keyof typeof PARTS;
/**
 * What a store adds to, read again inside the transaction that stores: a few rows per
 * account, quick to add up. The text parts (boards, their history, comments, chats,
 * entries) can be large; they are read just before the transaction, so it holds the
 * database's turn for as little as possible (lot 12). A store never adds to them, except a
 * new board, which a store at the same moment can only take a few kilobytes over.
 */
const STORED: readonly Part[] = ['images', 'files', 'publications'];
const TEXT: readonly Part[] = ['boards', 'history', 'comments', 'chat', 'proposals', 'entries'];

/** The text part of an account's count, read before the transaction that stores (`QuotaService.read`). */
export type QuotaRead = { ownerId: string; text: number };

const DELETED_PROJECTS = 'select owner_id as owner, count(*) as n from project where deleted_at is not null and owner_id in (?) group by owner_id';

const NONE: StorageUse = { images: 0, documents: 0, boards: 0, publications: 0, total: 0, deleted: 0, deletedProjects: 0 };
const mb = (bytes: number) => Math.max(1, Math.round(bytes / 1048576)).toLocaleString('en');

/** Writes are refused once an account stores this much of its quota (lot 12). */
export const WRITE_REFUSED_AT = 1.1;
/** How long a usage read for that refusal is reused, per owner. */
const CACHE_MS = 60_000;

/**
 * The storage quota of each account (lot 7, QUOTA_MB). It counts what the account owns,
 * by `owner_id`: a project's images, history, comments and chats follow it to a new owner.
 * Deleted projects count until `npm run purge`, or their owner, removes them (lot 12).
 * Checked before anything new is stored, inside the transaction that stores it; writes to
 * what exists are refused only once the account is well over (`assertRoom`).
 */
@Injectable()
export class QuotaService {
  private readonly cached = new Map<string, { total: number; at: number }>();
  /** When each account's cached usage was last dropped: a read that began before it is not kept. */
  private readonly forgotAt = new Map<string, number>();

  constructor(
    @Inject(CONFIG) private readonly config: Config,
    private readonly dataSource: DataSource,
  ) {}

  /** The account's quota in bytes, or null for none. */
  get quota(): number | null {
    return this.config.quotaBytes;
  }

  async usage(userId: string, m?: EntityManager): Promise<StorageUse> {
    return (await this.usageOf([userId], m)).get(userId) ?? { ...NONE };
  }

  /**
   * The storage of several accounts at once (the admin page), in chunks under SQLite's
   * parameter limit. Given a transaction's manager, it reads inside that transaction.
   */
  async usageOf(userIds: string[], m?: EntityManager): Promise<Map<string, StorageUse>> {
    const db = m ?? this.dataSource;
    const startedAt = Date.now();
    const out = new Map<string, StorageUse>(userIds.map((id) => [id, { ...NONE }]));
    for (let i = 0; i < userIds.length; i += 500) {
      const ids = userIds.slice(i, i + 500);
      const marks = ids.map(() => '?').join(',');
      for (const [part, sql] of Object.entries(PARTS)) {
        const rows = await db.query<{ owner: string; gone: number; bytes: number | null }[]>(sql.replace('(?)', `(${marks})`), ids);
        for (const r of rows) {
          const use = out.get(r.owner);
          if (!use) continue;
          const bytes = r.bytes ?? 0;
          use[INTO[part as keyof typeof PARTS]] += bytes;
          use.total += bytes;
          if (r.gone) use.deleted += bytes;
        }
      }
      for (const r of await db.query<{ owner: string; n: number }[]>(DELETED_PROJECTS.replace('(?)', `(${marks})`), ids)) {
        const use = out.get(r.owner);
        if (use) use.deletedProjects = r.n;
      }
    }
    for (const [id, use] of out) if ((this.forgotAt.get(id) ?? -1) < startedAt) this.cached.set(id, { total: use.total, at: startedAt });
    return out;
  }

  /** The bytes of some parts of one account, through `db`. */
  private async sum(db: EntityManager | DataSource, ownerId: string, parts: readonly Part[]): Promise<number> {
    let bytes = 0;
    for (const part of parts) {
      for (const r of await db.query<{ bytes: number | null }[]>(PARTS[part], [ownerId])) bytes += r.bytes ?? 0;
    }
    return bytes;
  }

  /** Before a transaction that stores: the text part of the owner's count, for `check`. */
  async read(ownerId: string): Promise<QuotaRead> {
    return { ownerId, text: this.config.quotaBytes === null ? 0 : await this.sum(this.dataSource, ownerId, TEXT) };
  }

  /**
   * Refuses to store `adding` more bytes for this account when it would go over its quota.
   * `owner` says whose storage it is: the person asking, or the project's owner (an editor
   * adding an image to someone else's project). Called with the manager of the transaction
   * that stores, so two stores at once cannot both pass: transactions run one at a time,
   * and what a store adds to is read again in it. `read` is the rest, from just before.
   */
  async check(m: EntityManager, read: QuotaRead, adding: number, owner: 'yours' | 'project'): Promise<void> {
    const quota = this.config.quotaBytes;
    if (quota === null) return;
    const total = read.text + (await this.sum(m, read.ownerId, STORED));
    if (total + adding <= quota) return;
    throw new ApiError('QUOTA_EXCEEDED', owner === 'yours'
      ? `Your storage is full (${mb(total)} of ${mb(quota)} MB). ${FREE_SPACE}`
      : `The owner of this project has used all their storage (${mb(quota)} MB).`);
  }

  /**
   * Refuses a change to what exists (a board change, a comment, a chat message, a source
   * entry) once the account stores more than 110% of its quota (lot 12). The margin lets
   * someone at their limit keep writing while they free space. Reads a usage at most a
   * minute old: the margin is there for what a minute adds.
   */
  async assertRoom(ownerId: string, owner: 'yours' | 'project'): Promise<void> {
    const quota = this.config.quotaBytes;
    if (quota === null) return;
    const hit = this.cached.get(ownerId);
    const total = hit && Date.now() - hit.at < CACHE_MS ? hit.total : (await this.usage(ownerId)).total;
    if (total <= quota * WRITE_REFUSED_AT) return;
    throw new ApiError('QUOTA_EXCEEDED', owner === 'yours'
      ? `Your storage is full (${mb(total)} of ${mb(quota)} MB), so changes are not saved. ${FREE_SPACE}`
      : `The owner of this project has used all their storage (${mb(quota)} MB), so changes are not saved.`);
  }

  /** Drops the cached usage of an account that just freed space, so its writes pass at once. */
  forget(ownerId: string): void {
    this.cached.delete(ownerId);
    this.forgotAt.set(ownerId, Date.now());
  }
}

const FREE_SPACE = 'Remove documents or projects you no longer need, and remove deleted projects for good in Settings.';
