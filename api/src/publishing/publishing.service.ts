import crypto from 'node:crypto';
import { Inject, Injectable } from '@nestjs/common';
import { DataSource, In } from 'typeorm';
import type { Board } from '@paperclip/core/model';
import { assemblePiece, type CiteSource, type Piece } from '@paperclip/core/writing';
import { ApiError } from '../common/api-error';
import { nowIso } from '../common/ids';
import { CONFIG, type Config } from '../config/config';
import type { ProjectEntity } from '../projects/entities/project.entity';
import { ProjectMemberEntity } from '../projects/entities/project-member.entity';
import { SourceEntity } from '../sources/entities/source.entity';
import type { SessionUser } from '../common/session/session-user';
import { FriendsService } from '../friends/friends.service';
import { SourceLibraryService } from '../sources/source-library.service';
import type { PublicationStatus } from './dto/publication.dto';
import { PublicationEntity } from './entities/publication.entity';
import { pageUrl } from './page-html';
import { PublicationFilesService } from './publication-files.service';

const ID_CHARS = 'abcdefghijklmnopqrstuvwxyz0123456789';
/** The public id: 12 random letters and digits (62 bits), so an address cannot be guessed. */
export const publicId = () => Array.from({ length: 12 }, () => ID_CHARS[crypto.randomInt(ID_CHARS.length)]).join('');
/** "<id>-<slug>", or the id alone. */
export const REF = /^([a-z0-9]{12})(?:-[a-z0-9-]{0,80})?$/;

/** Publishing (lot 9): what the commands and queries share. */
@Injectable()
export class PublishingService {
  /** Publishing or unpublishing in progress, per project (one API process). */
  private readonly locks = new Map<string, Promise<unknown>>();

  constructor(
    @Inject(CONFIG) private readonly config: Config,
    private readonly dataSource: DataSource,
    private readonly library: SourceLibraryService,
    private readonly files: PublicationFilesService,
    private readonly friends: FriendsService,
  ) {}

  /**
   * Who may read a published piece: anyone for a link or public piece while publishing is
   * on; for a piece shared with friends (lot 5), its author, their friends and the
   * project's members (who see it published in the app), signed in, whether publishing is
   * on or not. 'sign-in' when nobody is signed in on a friends piece.
   */
  async readable(row: PublicationEntity, user: SessionUser | null): Promise<'yes' | 'no' | 'sign-in'> {
    if (row.audience !== 'friends') return this.config.publishing ? 'yes' : 'no';
    if (!user) return 'sign-in';
    if (user.id === row.ownerId || (await this.friends.areFriends(user.id, row.ownerId))) return 'yes';
    const member = await this.dataSource.manager.countBy(ProjectMemberEntity, { projectId: row.projectId, userId: user.id });
    return member > 0 ? 'yes' : 'no';
  }

  /** How a piece names its author: their name, or the start of their address. */
  async authorName(userId: string): Promise<string | null> {
    const u = (await this.dataSource.query<{ name: string | null; email: string }[]>('select name, email from "user" where id = ?', [userId]))[0];
    return u ? u.name || u.email.split('@')[0] : null;
  }

  /**
   * Runs `work` alone for the project: nothing else publishes or unpublishes it meanwhile.
   * With `wait` false, answers null at once when something already does (a second publish);
   * with `wait` true, runs after it (taking a piece down must happen).
   */
  async exclusive<T>(projectId: string, work: () => Promise<T>, wait = false): Promise<T | null> {
    const held = this.locks.get(projectId);
    if (held && !wait) return null;
    const run = (held ?? Promise.resolve()).then(() => undefined, () => undefined).then(work);
    const tail = run.then(() => undefined, () => undefined);
    this.locks.set(projectId, tail);
    try {
      return await run;
    } finally {
      if (this.locks.get(projectId) === tail) this.locks.delete(projectId);
    }
  }

  /** The piece of a project as an export sees it, and the sources it cites. */
  async pieceOf(project: ProjectEntity): Promise<{ piece: Piece; cites: Map<string, CiteSource> }> {
    const board = JSON.parse(project.state) as Board;
    const cites = new Map<string, CiteSource>((await this.library.projectSources(project.id)).map((s) => [s.id, s]));
    return { piece: assemblePiece(board, cites), cites };
  }

  /**
   * Sources the piece cites that their owner hid from friends: publishing shows their
   * citation to everyone, so the owner is told before.
   */
  async privateSources(piece: Piece): Promise<{ id: string; title: string }[]> {
    const ids = [...new Set(piece.sections.flatMap((s) => s.blocks).map((b) => b.capsule.sourceId).filter((x): x is string => Boolean(x)))];
    if (!ids.length) return [];
    const rows = await this.dataSource.manager.find(SourceEntity, { select: { id: true, title: true, url: true }, where: { id: In(ids), visibility: 'private' }, order: { title: 'ASC' } });
    return rows.map((r) => ({ id: r.id, title: r.title || r.url || 'Untitled source' }));
  }

  publicationOf(projectId: string): Promise<PublicationEntity | null> {
    return this.dataSource.manager.findOneBy(PublicationEntity, { projectId });
  }

  status(row: PublicationEntity | null, project: ProjectEntity, opts: { canPublish: boolean; privateSources: { id: string; title: string }[] }): PublicationStatus {
    return {
      enabled: this.config.publishing,
      // The owner can always share with friends (lot 5); `enabled` says whether link and public are offered.
      canPublish: opts.canPublish,
      publication: row && {
        url: pageUrl(this.config.appUrl, row.id, row.slug),
        audience: row.audience,
        live: row.snapshot !== null && row.removedAt === null,
        removed: row.removedAt !== null,
        publishedAt: row.publishedAt,
        updatedAt: row.updatedAt,
        unpublishedAt: row.unpublishedAt,
        stale: row.snapshot !== null && (row.boardVersion !== project.version || row.title !== project.title),
      },
      privateSources: opts.privateSources,
    };
  }

  /**
   * Takes a project's piece down: its snapshot and its files go (and stop counting in the
   * quota, lot 7), the row (and so the address) stays. Run under `exclusive`. The version moves too, so a publish that raced it
   * fails its guarded update instead of putting the piece back.
   */
  async unpublish(projectId: string): Promise<PublicationEntity | null> {
    const row = await this.publicationOf(projectId);
    if (!row || row.snapshot === null) return row;
    const at = nowIso();
    const done = await this.dataSource.transaction((m) => m.createQueryBuilder().update(PublicationEntity)
      .set({ snapshot: null, filesSize: 0, unpublishedAt: at, version: row.version + 1 })
      .where('id = :id and version = :was', { id: row.id, was: row.version }).execute());
    if (!done.affected) throw new ApiError('PUBLISHING_BUSY', 'The piece was published from somewhere else at the same time. Try again.');
    await this.files.remove(row.id);
    return { ...row, snapshot: null, filesSize: 0, unpublishedAt: at, version: row.version + 1 };
  }
}
