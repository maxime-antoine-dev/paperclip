import { Injectable } from '@nestjs/common';
import { DataSource, type EntityManager } from 'typeorm';
import {
  SOURCE_LIMITS, completeSource, duplicateIndex, findDuplicate, sourceKeys,
  type FriendSource, type LibrarySource, type ProjectSource, type Source, type SourceFields,
} from '@paperclip/core/sources';
import { nowIso, serverId } from '../common/ids';
import { QuotaService } from '../quota/quota.service';
import { WriteBudget } from '../quota/write-budget.service';
import { SourceEntity } from './entities/source.entity';

/** A document as stored: what the source row records about its file. */
export type StoredFile = { name: string; mime: string; size: number; hash: string };

export function sourceOf(r: SourceEntity): Source {
  return {
    id: r.id, kind: r.kind, kindUnsure: Boolean(r.kindUnsure), title: r.title, authors: JSON.parse(r.authors) as string[], year: r.year,
    publishedIn: r.publishedIn, publisher: r.publisher, doi: r.doi, isbn: r.isbn, url: r.url, accessed: r.accessed,
    pages: r.pages, tags: JSON.parse(r.tags) as string[], note: r.note, check: r.toCheck, visibility: r.visibility,
    file: r.fileName ? { name: r.fileName, mime: r.fileMime ?? '', size: r.fileSize ?? 0 } : null,
    createdAt: r.createdAt, updatedAt: r.updatedAt, ...(r.copiedFrom ? { copiedFrom: r.copiedFrom } : {}),
  };
}

function columnsOf(f: SourceFields): Partial<SourceEntity> {
  return {
    kind: f.kind, kindUnsure: f.kindUnsure ? 1 : 0, title: f.title, authors: JSON.stringify(f.authors), year: f.year,
    publishedIn: f.publishedIn, publisher: f.publisher, doi: f.doi, isbn: f.isbn, url: f.url, accessed: f.accessed,
    pages: f.pages, tags: JSON.stringify(f.tags), note: f.note, toCheck: f.check, visibility: f.visibility,
  };
}

const fileColumns = (file: StoredFile | null): Partial<SourceEntity> => ({
  fileName: file?.name ?? null, fileMime: file?.mime ?? null, fileSize: file?.size ?? null, fileHash: file?.hash ?? null,
});

/**
 * The source library (lot 2): one per account, private to it. People in a project see the
 * sources its capsules cite (the citation, not the owner's notes) through the project.
 */
@Injectable()
export class SourceLibraryService {
  constructor(
    private readonly dataSource: DataSource,
    private readonly quota: QuotaService,
    private readonly budget: WriteBudget,
  ) {}

  /**
   * Lot 12: a source entry counts for the library's owner, so `write` is refused well over
   * their quota, and counted against their hour of writing if it succeeds.
   */
  async withRoom<T>(userId: string, fields: unknown, write: () => Promise<T>): Promise<T> {
    await this.quota.assertRoom(userId, 'yours');
    return this.budget.within(userId, Buffer.byteLength(JSON.stringify(fields)), write);
  }

  /** After a source or a document is removed: the owner's writes pass at once if that was enough. */
  freed(userId: string): void {
    this.quota.forget(userId);
  }

  newId = () => serverId('src');

  get(sourceId: string, m: EntityManager = this.dataSource.manager): Promise<SourceEntity | null> {
    return m.findOneBy(SourceEntity, { id: sourceId });
  }

  /** Your library, newest first, each source with the projects you can open that cite it. */
  async list(userId: string): Promise<LibrarySource[]> {
    const rows = await this.dataSource.manager.find(SourceEntity, { where: { ownerId: userId }, order: { updatedAt: 'DESC', id: 'ASC' } });
    const uses = await this.dataSource.query<{ source_id: string; id: string; title: string }[]>(
      `select ps.source_id, p.id, p.title from project_source ps
       join source s on s.id = ps.source_id
       join project p on p.id = ps.project_id and p.deleted_at is null
       join project_member m on m.project_id = p.id and m.user_id = ?
       where s.owner_id = ? order by p.title`,
      [userId, userId],
    );
    const byId = new Map<string, { id: string; title: string }[]>();
    for (const u of uses) byId.set(u.source_id, [...(byId.get(u.source_id) ?? []), { id: u.id, title: u.title }]);
    return rows.map((r) => ({ ...sourceOf(r), projects: byId.get(r.id) ?? [] }));
  }

  /** What duplicate detection compares: identifiers only, for the whole library. */
  keysOf(userId: string, m: EntityManager = this.dataSource.manager): Promise<{ id: string; doi: string; isbn: string; url: string }[]> {
    return m.find(SourceEntity, { select: { id: true, doi: true, isbn: true, url: true }, where: { ownerId: userId } });
  }

  byFileHash(userId: string, hash: string): Promise<SourceEntity | null> {
    return this.dataSource.manager.findOneBy(SourceEntity, { ownerId: userId, fileHash: hash });
  }

  /**
   * Your friends' sources (lot 5), newest first: the ones they did not hide from friends,
   * as citations only (no notes, no document).
   */
  async friendSources(userId: string): Promise<FriendSource[]> {
    // One query, joined: a list of ids would grow with the friends' libraries.
    const { entities, raw } = await this.dataSource.manager
      .createQueryBuilder(SourceEntity, 's')
      .innerJoin('friendship', 'f', '(f.user_a = :me and f.user_b = s.owner_id) or (f.user_b = :me and f.user_a = s.owner_id)', { me: userId })
      .innerJoin('user', 'u', 'u.id = s.owner_id')
      .addSelect(['u.name as owner_name', 'u.email as owner_email'])
      .where("s.visibility = 'friends'")
      .orderBy('s.updated_at', 'DESC')
      .addOrderBy('s.id')
      .getRawAndEntities<{ s_id: string; owner_name: string | null; owner_email: string }>();
    const owners = new Map(raw.map((u) => [u.s_id, u.owner_name || u.owner_email.split('@')[0]]));
    return entities.map((r) => {
      const { note: _n, check: _c, visibility: _v, file: _f, copiedFrom: _cf, ...rest } = sourceOf(r);
      return { ...rest, owner: { id: r.ownerId, name: owners.get(r.id) ?? 'A friend' } };
    });
  }

  async create(m: EntityManager, userId: string, f: SourceFields, file: StoredFile | null, sourceId = this.newId(), copiedFrom: string | null = null): Promise<Source> {
    const at = nowIso();
    await m.insert(SourceEntity, { id: sourceId, ownerId: userId, ...columnsOf(f), ...fileColumns(file), copiedFrom, createdAt: at, updatedAt: at });
    return sourceOf((await m.findOneBy(SourceEntity, { id: sourceId }))!);
  }

  async update(m: EntityManager, sourceId: string, f: SourceFields): Promise<Source> {
    await m.update(SourceEntity, { id: sourceId }, { ...columnsOf(f), updatedAt: nowIso() });
    return sourceOf((await m.findOneBy(SourceEntity, { id: sourceId }))!);
  }

  async setFile(m: EntityManager, sourceId: string, file: StoredFile | null): Promise<Source> {
    await m.update(SourceEntity, { id: sourceId }, { ...fileColumns(file), updatedAt: nowIso() });
    return sourceOf((await m.findOneBy(SourceEntity, { id: sourceId }))!);
  }

  /** Projects whose capsules point to a source (live or deleted), to tell open boards it changed. */
  async projectsCiting(sourceId: string): Promise<string[]> {
    const rows = await this.dataSource.query<{ project_id: string }[]>('select project_id from project_source where source_id = ?', [sourceId]);
    return rows.map((r) => r.project_id);
  }

  async citedBy(projectId: string, sourceId: string): Promise<boolean> {
    const rows = await this.dataSource.query<unknown[]>('select 1 from project_source where project_id = ? and source_id = ?', [projectId, sourceId]);
    return rows.length > 0;
  }

  /** The sources a project cites, as its members see them: no notes, no visibility. */
  async projectSources(projectId: string): Promise<ProjectSource[]> {
    const ids = await this.dataSource.query<{ source_id: string; owner_name: string; owner_email: string }[]>(
      `select s.id as source_id, u.name as owner_name, u.email as owner_email from project_source ps
       join source s on s.id = ps.source_id join "user" u on u.id = s.owner_id
       where ps.project_id = ? order by s.title`,
      [projectId],
    );
    // findBy with no conditions would load every source.
    if (!ids.length) return [];
    const rows = new Map(
      (await this.dataSource.manager.findBy(SourceEntity, ids.map((r) => ({ id: r.source_id })))).map((r) => [r.id, r]),
    );
    return ids.flatMap((u) => {
      const r = rows.get(u.source_id);
      if (!r) return [];
      const { note: _n, check: _c, visibility: _v, ...rest } = sourceOf(r);
      return [{ ...rest, owner: { id: r.ownerId, name: u.owner_name || u.owner_email.split('@')[0] } }];
    });
  }

  /**
   * Brings the sources of a version 2 board export into the importer's library, inside the
   * caller's transaction, and returns how the file's source ids map to library ids. A
   * source you already have is reused rather than copied: the same id (your own export,
   * back on this server), or the same DOI, ISBN or link.
   */
  async importFromBoardFile(m: EntityManager, userId: string, raw: unknown[], warnings: string[]): Promise<Map<string, string>> {
    const map = new Map<string, string>();
    const index = duplicateIndex(await this.keysOf(userId, m));
    let reused = 0;
    for (const [i, item] of raw.slice(0, SOURCE_LIMITS.perImport).entries()) {
      if (typeof item !== 'object' || item === null || Array.isArray(item)) continue;
      const fields0 = item as Record<string, unknown>;
      if (typeof fields0.id !== 'string') continue;
      if ((await this.get(fields0.id, m))?.ownerId === userId) {
        map.set(fields0.id, fields0.id);
        reused += 1;
        continue;
      }
      const fields = completeSource(fields0, {
        lenient: true,
        warn: (msg) => {
          if (warnings.length < 50) warnings.push(`Source ${i + 1}: ${msg}`);
        },
      });
      if (!fields.title && !fields.url) continue;
      const dup = findDuplicate(fields, index);
      if (dup) {
        map.set(fields0.id, dup.id);
        reused += 1;
        continue;
      }
      const created = await this.create(m, userId, fields, null);
      for (const k of sourceKeys(fields)) index.set(k, { id: created.id, doi: fields.doi, isbn: fields.isbn, url: fields.url });
      map.set(fields0.id, created.id);
    }
    if (raw.length > SOURCE_LIMITS.perImport) warnings.push(`Only the first ${SOURCE_LIMITS.perImport} sources were imported.`);
    if (reused) warnings.push(`${reused} source${reused > 1 ? 's' : ''} matched your library and ${reused > 1 ? 'were' : 'was'} reused.`);
    return map;
  }
}
