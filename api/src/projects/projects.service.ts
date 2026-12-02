import { Injectable } from '@nestjs/common';
import { DataSource, type EntityManager, IsNull } from 'typeorm';
import { sourceIdsOf, summarize, type Board, type Role } from '@paperclip/core/model';
import { ApiError } from '../common/api-error';
import { nowIso, serverId } from '../common/ids';
import { UserEntity } from '../auth/entities/user.entity';
import { ProjectSourceEntity } from '../sources/entities/project-source.entity';
import { SourceEntity } from '../sources/entities/source.entity';
import { ProjectMemberEntity } from './entities/project-member.entity';
import { ProjectEntity } from './entities/project.entity';

export type PublicUser = { id: string; name: string; email: string; image: string | null };

/**
 * Projects as rows: reading them, creating one with its owner, and keeping the list of
 * sources a board cites in step. Methods that write take the EntityManager of the
 * caller's transaction.
 */
@Injectable()
export class ProjectsService {
  constructor(private readonly dataSource: DataSource) {}

  /** A project that is not deleted. */
  findLive(projectId: string, m: EntityManager = this.dataSource.manager): Promise<ProjectEntity | null> {
    return m.findOneBy(ProjectEntity, { id: projectId, deletedAt: IsNull() });
  }

  member(projectId: string, userId: string, m: EntityManager = this.dataSource.manager): Promise<ProjectMemberEntity | null> {
    return m.findOneBy(ProjectMemberEntity, { projectId, userId });
  }

  async roleOf(projectId: string, userId: string, m: EntityManager = this.dataSource.manager): Promise<Role | null> {
    return (await this.member(projectId, userId, m))?.role ?? null;
  }

  async user(userId: string, m: EntityManager = this.dataSource.manager): Promise<PublicUser | null> {
    const u = await m.findOneBy(UserEntity, { id: userId });
    return u ? { id: u.id, name: u.name, email: u.email, image: u.image } : null;
  }

  /** Adds or updates a member. On an update the date they joined stays. */
  async addMember(m: EntityManager, projectId: string, userId: string, role: Role, viaLinkId: string | null): Promise<void> {
    await m
      .createQueryBuilder()
      .insert()
      .into(ProjectMemberEntity)
      .values({ projectId, userId, role, viaLinkId, createdAt: nowIso() })
      .orUpdate(['role', 'via_link_id'], ['project_id', 'user_id'])
      .execute();
  }

  async create(m: EntityManager, ownerId: string, title: string, board: Board): Promise<ProjectEntity> {
    const at = nowIso();
    const project = m.create(ProjectEntity, {
      id: serverId('p'), title, ownerId, state: JSON.stringify(board), version: 0, summary: JSON.stringify(summarize(board)),
      createdAt: at, updatedAt: at, deletedAt: null,
    });
    await m.insert(ProjectEntity, project);
    await this.addMember(m, project.id, ownerId, 'owner', null);
    await this.syncProjectSources(m, project.id, board);
    return project;
  }

  /** Makes project_source list exactly the sources the board points to (ids of deleted sources are skipped). */
  async syncProjectSources(m: EntityManager, projectId: string, board: Board): Promise<void> {
    const want = sourceIdsOf(board);
    const have = new Set((await m.findBy(ProjectSourceEntity, { projectId })).map((r) => r.sourceId));
    for (const sourceId of want) {
      if (have.has(sourceId)) continue;
      if (await m.existsBy(SourceEntity, { id: sourceId })) await m.insert(ProjectSourceEntity, { projectId, sourceId });
    }
    for (const sourceId of have) if (!want.has(sourceId)) await m.delete(ProjectSourceEntity, { projectId, sourceId });
  }

  /** The ids of every project someone owns, deleted ones included (their files go with the account). */
  async ownedIds(userId: string): Promise<string[]> {
    return (await this.dataSource.manager.find(ProjectEntity, { select: { id: true }, where: { ownerId: userId } })).map((p) => p.id);
  }
}

const TITLE_MAX = 160;

/** A project title as people type it: trimmed, required, at most 160 characters. */
export function projectTitle(v: unknown): string {
  const t = typeof v === 'string' ? v.trim() : '';
  if (!t) throw new ApiError('INVALID_REQUEST', 'A project needs a title.');
  if (t.length > TITLE_MAX) throw new ApiError('INVALID_REQUEST', `A project title has at most ${TITLE_MAX} characters.`);
  return t;
}
