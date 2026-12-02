import { type IQueryHandler, QueryHandler } from '@nestjs/cqrs';
import type { ProjectSource } from '@paperclip/core/sources';
import { ProjectAccessService } from '../../../projects/project-access.service';
import { SourceLibraryService } from '../../source-library.service';
import { ListProjectSourcesQuery } from './list-project-sources.query';

@QueryHandler(ListProjectSourcesQuery)
export class ListProjectSourcesHandler implements IQueryHandler<ListProjectSourcesQuery, { sources: ProjectSource[] }> {
  constructor(
    private readonly access: ProjectAccessService,
    private readonly library: SourceLibraryService,
  ) {}

  async execute({ projectId, viewer }: ListProjectSourcesQuery): Promise<{ sources: ProjectSource[] }> {
    const { project } = await this.access.check(projectId, viewer, 'viewer');
    return { sources: await this.library.projectSources(project.id) };
  }
}
