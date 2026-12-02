import { CommandHandler, EventBus, type ICommandHandler } from '@nestjs/cqrs';
import { DataSource } from 'typeorm';
import { nowIso } from '../../../common/ids';
import { ProjectEntity } from '../../entities/project.entity';
import { ProjectRenamedEvent } from '../../events/project-renamed.event';
import { ProjectAccessService } from '../../project-access.service';
import { projectTitle } from '../../projects.service';
import { RenameProjectCommand } from './rename-project.command';

@CommandHandler(RenameProjectCommand)
export class RenameProjectHandler implements ICommandHandler<RenameProjectCommand, void> {
  constructor(
    private readonly dataSource: DataSource,
    private readonly access: ProjectAccessService,
    private readonly events: EventBus,
  ) {}

  async execute({ projectId, viewer, title }: RenameProjectCommand): Promise<void> {
    const { project } = await this.access.check(projectId, viewer, 'editor');
    const name = projectTitle(title);
    await this.dataSource.transaction((m) => m.update(ProjectEntity, { id: project.id }, { title: name, updatedAt: nowIso() }));
    this.events.publish(new ProjectRenamedEvent(project.id));
  }
}
