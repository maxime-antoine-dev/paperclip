import { type IQueryHandler, QueryHandler } from '@nestjs/cqrs';
import type { Role } from '@paperclip/core/model';
import { ProjectAccessService } from '../../project-access.service';
import { CheckProjectAccessQuery } from './check-project-access.query';

@QueryHandler(CheckProjectAccessQuery)
export class CheckProjectAccessHandler implements IQueryHandler<CheckProjectAccessQuery, Role> {
  constructor(private readonly access: ProjectAccessService) {}

  async execute({ projectId, viewer, min }: CheckProjectAccessQuery): Promise<Role> {
    return (await this.access.check(projectId, viewer, min)).role;
  }
}
