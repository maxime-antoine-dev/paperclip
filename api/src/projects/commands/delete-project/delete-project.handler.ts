import { CommandHandler, EventBus, type ICommandHandler } from '@nestjs/cqrs';
import { DataSource } from 'typeorm';
import { nowIso } from '../../../common/ids';
import { ProjectEntity } from '../../entities/project.entity';
import { ProjectDeletedEvent } from '../../events/project-deleted.event';
import { ProjectAccessService } from '../../project-access.service';
import { DeleteProjectCommand } from './delete-project.command';

@CommandHandler(DeleteProjectCommand)
export class DeleteProjectHandler implements ICommandHandler<DeleteProjectCommand, void> {
  constructor(
    private readonly dataSource: DataSource,
    private readonly access: ProjectAccessService,
    private readonly events: EventBus,
  ) {}

  async execute({ projectId, viewer }: DeleteProjectCommand): Promise<void> {
    const { project } = await this.access.check(projectId, viewer, 'owner');
    await this.dataSource.transaction((m) => m.update(ProjectEntity, { id: project.id }, { deletedAt: nowIso() }));
    this.events.publish(new ProjectDeletedEvent(project.id));
  }
}
