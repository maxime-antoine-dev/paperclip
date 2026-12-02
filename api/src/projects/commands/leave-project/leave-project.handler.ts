import { CommandHandler, type ICommandHandler } from '@nestjs/cqrs';
import { DataSource, Not } from 'typeorm';
import { ApiError } from '../../../common/api-error';
import { ProjectMemberEntity } from '../../entities/project-member.entity';
import { ProjectAccessService } from '../../project-access.service';
import { LeaveProjectCommand } from './leave-project.command';

@CommandHandler(LeaveProjectCommand)
export class LeaveProjectHandler implements ICommandHandler<LeaveProjectCommand, void> {
  constructor(
    private readonly dataSource: DataSource,
    private readonly access: ProjectAccessService,
  ) {}

  async execute({ projectId, viewer }: LeaveProjectCommand): Promise<void> {
    const { project, role, user } = await this.access.check(projectId, viewer, 'viewer');
    if (role === 'owner') throw new ApiError('INVALID_REQUEST', 'The owner cannot leave their own project.');
    if (!user) return;
    await this.dataSource.transaction((m) => m.delete(ProjectMemberEntity, { projectId: project.id, userId: user.id, role: Not('owner') }));
  }
}
