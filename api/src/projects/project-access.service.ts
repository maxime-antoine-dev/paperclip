import { Injectable } from '@nestjs/common';
import { DataSource, type EntityManager, IsNull } from 'typeorm';
import type { Role } from '@paperclip/core/model';
import { ApiError } from '../common/api-error';
import type { SessionUser, Viewer } from '../common/session/session-user';
import { ShareLinkEntity } from '../sharing/entities/share-link.entity';
import { ProjectEntity } from './entities/project.entity';
import { ProjectsService } from './projects.service';

export const RANK: Record<Role, number> = { viewer: 1, editor: 2, owner: 3 };

export type ProjectAccess = { project: ProjectEntity; role: Role; user: SessionUser | null };

/**
 * Who may do what on a project: a member's role, or a share-link token, which gives
 * anonymous visitors view access. Every project command and query asks it first.
 */
@Injectable()
export class ProjectAccessService {
  constructor(
    private readonly dataSource: DataSource,
    private readonly projects: ProjectsService,
  ) {}

  /** The live share link with this token, on a project that is not deleted. */
  async activeLink(token: string, m: EntityManager = this.dataSource.manager): Promise<ShareLinkEntity | null> {
    const link = await m.findOneBy(ShareLinkEntity, { token, revokedAt: IsNull() });
    if (!link) return null;
    return (await this.projects.findLive(link.projectId, m)) ? link : null;
  }

  /** The viewer's access to a project, or 404 (no such project, or no access) or 403 (not enough). */
  async check(projectId: string, viewer: Viewer, min: Role, m: EntityManager = this.dataSource.manager): Promise<ProjectAccess> {
    const project = await this.projects.findLive(projectId, m);
    const { user } = viewer;
    let role: Role | null = null;
    if (project && user) role = await this.projects.roleOf(project.id, user.id, m);
    if (project && !role && viewer.shareToken) {
      const link = await this.activeLink(viewer.shareToken, m);
      // Anonymous visitors can only view, whatever the link allows: editing is attributed to an account.
      if (link && link.projectId === project.id) role = user ? link.role : 'viewer';
    }
    if (!project || !role) throw new ApiError('PROJECT_NOT_FOUND', 'This project does not exist, or you do not have access to it.');
    if (RANK[role] < RANK[min]) {
      throw min === 'owner'
        ? new ApiError('OWNER_ONLY', 'Only the owner can do this.')
        : new ApiError('READ_ONLY', 'You can view this project but not change it.');
    }
    return { project, role, user };
  }
}
