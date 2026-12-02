import { type IQueryHandler, QueryHandler } from '@nestjs/cqrs';
import { ProjectAccessService } from '../../../projects/project-access.service';
import { GetBoardVersionQuery } from './get-board-version.query';

@QueryHandler(GetBoardVersionQuery)
export class GetBoardVersionHandler implements IQueryHandler<GetBoardVersionQuery, { projectId: string; version: number }> {
  constructor(private readonly access: ProjectAccessService) {}

  async execute({ projectId, viewer }: GetBoardVersionQuery): Promise<{ projectId: string; version: number }> {
    const { project } = await this.access.check(projectId, viewer, 'viewer');
    return { projectId: project.id, version: project.version };
  }
}
