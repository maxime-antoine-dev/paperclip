import { type IQueryHandler, QueryHandler } from '@nestjs/cqrs';
import type { ProjectDetailDto } from '../../dto/project.dto';
import { ProjectAccessService } from '../../project-access.service';
import { ProjectsService } from '../../projects.service';
import { GetProjectQuery } from './get-project.query';

@QueryHandler(GetProjectQuery)
export class GetProjectHandler implements IQueryHandler<GetProjectQuery, ProjectDetailDto> {
  constructor(
    private readonly access: ProjectAccessService,
    private readonly projects: ProjectsService,
  ) {}

  async execute({ projectId, viewer }: GetProjectQuery): Promise<ProjectDetailDto> {
    const { project, role } = await this.access.check(projectId, viewer, 'viewer');
    const owner = await this.projects.user(project.ownerId);
    return {
      project: { id: project.id, title: project.title, role, owner: owner ? { name: owner.name, email: owner.email } : null, updatedAt: project.updatedAt },
      board: JSON.parse(project.state) as Record<string, unknown>,
      version: project.version,
    };
  }
}
