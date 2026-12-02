import { type IQueryHandler, QueryHandler } from '@nestjs/cqrs';
import type { Role } from '@paperclip/core/model';
import { ApiError } from '../../../common/api-error';
import { ProjectAccessService } from '../../../projects/project-access.service';
import { ProjectsService } from '../../../projects/projects.service';
import { GetShareLinkQuery } from './get-share-link.query';

export type ShareLinkInfo = {
  project: { id: string; title: string; owner: string | null };
  role: 'editor' | 'viewer';
  memberRole: Role | null;
};

@QueryHandler(GetShareLinkQuery)
export class GetShareLinkHandler implements IQueryHandler<GetShareLinkQuery, ShareLinkInfo> {
  constructor(
    private readonly access: ProjectAccessService,
    private readonly projects: ProjectsService,
  ) {}

  async execute({ token, user }: GetShareLinkQuery): Promise<ShareLinkInfo> {
    const link = await this.access.activeLink(token);
    const project = link ? await this.projects.findLive(link.projectId) : null;
    if (!link || !project) throw new ApiError('NOT_FOUND', 'This link was turned off or never existed.');
    const owner = await this.projects.user(project.ownerId);
    return {
      project: { id: project.id, title: project.title, owner: owner?.name || null },
      role: link.role,
      memberRole: user ? await this.projects.roleOf(project.id, user.id) : null,
    };
  }
}
