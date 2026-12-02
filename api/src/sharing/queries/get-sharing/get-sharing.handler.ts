import { type IQueryHandler, QueryHandler } from '@nestjs/cqrs';
import { ProjectAccessService } from '../../../projects/project-access.service';
import { SharingService, type Sharing } from '../../sharing.service';
import { GetSharingQuery } from './get-sharing.query';

@QueryHandler(GetSharingQuery)
export class GetSharingHandler implements IQueryHandler<GetSharingQuery, Sharing> {
  constructor(
    private readonly access: ProjectAccessService,
    private readonly sharing: SharingService,
  ) {}

  async execute({ projectId, viewer }: GetSharingQuery): Promise<Sharing> {
    const { project } = await this.access.check(projectId, viewer, 'owner');
    return this.sharing.sharing(project.id);
  }
}
