import { CommandHandler, EventBus, type ICommandHandler } from '@nestjs/cqrs';
import { DataSource } from 'typeorm';
import { nowIso, secretToken, serverId } from '../../../common/ids';
import { ProjectMemberEntity } from '../../../projects/entities/project-member.entity';
import { ProjectAccessService } from '../../../projects/project-access.service';
import { ShareLinkEntity } from '../../entities/share-link.entity';
import { ProjectAccessChangedEvent } from '../../events/project-access-changed.event';
import { SharingService, sharedRole, type Sharing } from '../../sharing.service';
import { SetLinkCommand } from './set-link.command';

@CommandHandler(SetLinkCommand)
export class SetLinkHandler implements ICommandHandler<SetLinkCommand, Sharing> {
  constructor(
    private readonly dataSource: DataSource,
    private readonly access: ProjectAccessService,
    private readonly sharing: SharingService,
    private readonly events: EventBus,
  ) {}

  async execute(cmd: SetLinkCommand): Promise<Sharing> {
    const { project, user } = await this.access.check(cmd.projectId, cmd.viewer, 'owner');
    const role = cmd.role == null ? null : sharedRole(cmd.role);
    await this.dataSource.transaction(async (m) => {
      const current = await this.sharing.linkOf(project.id, m);
      if (!role) {
        // Members who came through the link go with it (foreign key cascade).
        if (current) await m.delete(ShareLinkEntity, { id: current.id });
        return;
      }
      if (current) {
        await m.update(ShareLinkEntity, { id: current.id }, { role });
        // Their role follows the link's.
        await m.update(ProjectMemberEntity, { viaLinkId: current.id }, { role });
        return;
      }
      await m.insert(ShareLinkEntity, {
        id: serverId('lnk'), projectId: project.id, token: secretToken(), role, createdBy: user!.id, createdAt: nowIso(), revokedAt: null,
      });
    });
    this.events.publish(new ProjectAccessChangedEvent(project.id));
    return this.sharing.sharing(project.id);
  }
}
