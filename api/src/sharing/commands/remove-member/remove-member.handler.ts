import { CommandHandler, EventBus, type ICommandHandler } from '@nestjs/cqrs';
import { DataSource, Not } from 'typeorm';
import { ProjectMemberEntity } from '../../../projects/entities/project-member.entity';
import { ProjectAccessService } from '../../../projects/project-access.service';
import { ProjectAccessChangedEvent } from '../../events/project-access-changed.event';
import { SharingService, type Sharing } from '../../sharing.service';
import { RemoveMemberCommand } from './remove-member.command';

@CommandHandler(RemoveMemberCommand)
export class RemoveMemberHandler implements ICommandHandler<RemoveMemberCommand, Sharing> {
  constructor(
    private readonly dataSource: DataSource,
    private readonly access: ProjectAccessService,
    private readonly sharing: SharingService,
    private readonly events: EventBus,
  ) {}

  async execute(cmd: RemoveMemberCommand): Promise<Sharing> {
    const { project } = await this.access.check(cmd.projectId, cmd.viewer, 'owner');
    await this.dataSource.transaction((m) => m.delete(ProjectMemberEntity, { projectId: project.id, userId: cmd.userId, role: Not('owner') }));
    this.events.publish(new ProjectAccessChangedEvent(project.id));
    return this.sharing.sharing(project.id);
  }
}
