import { CommandHandler, EventBus, type ICommandHandler } from '@nestjs/cqrs';
import { DataSource, Not } from 'typeorm';
import { ProjectMemberEntity } from '../../../projects/entities/project-member.entity';
import { ProjectAccessService } from '../../../projects/project-access.service';
import { ProjectAccessChangedEvent } from '../../events/project-access-changed.event';
import { SharingService, sharedRole, type Sharing } from '../../sharing.service';
import { SetMemberRoleCommand } from './set-member-role.command';

/** A role set by the owner is direct: the member no longer depends on the share link. */
@CommandHandler(SetMemberRoleCommand)
export class SetMemberRoleHandler implements ICommandHandler<SetMemberRoleCommand, Sharing> {
  constructor(
    private readonly dataSource: DataSource,
    private readonly access: ProjectAccessService,
    private readonly sharing: SharingService,
    private readonly events: EventBus,
  ) {}

  async execute(cmd: SetMemberRoleCommand): Promise<Sharing> {
    const { project } = await this.access.check(cmd.projectId, cmd.viewer, 'owner');
    const role = sharedRole(cmd.role);
    await this.dataSource.transaction((m) =>
      m.update(ProjectMemberEntity, { projectId: project.id, userId: cmd.userId, role: Not('owner') }, { role, viaLinkId: null }),
    );
    this.events.publish(new ProjectAccessChangedEvent(project.id));
    return this.sharing.sharing(project.id);
  }
}
