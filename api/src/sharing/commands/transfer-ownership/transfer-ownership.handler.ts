import { CommandHandler, EventBus, type ICommandHandler } from '@nestjs/cqrs';
import { ApiError } from '../../../common/api-error';
import { DataSource } from 'typeorm';
import { ProjectMemberEntity } from '../../../projects/entities/project-member.entity';
import { ProjectEntity } from '../../../projects/entities/project.entity';
import { ProjectAccessService } from '../../../projects/project-access.service';
import { QuotaService } from '../../../quota/quota.service';
import { OwnershipTransferredEvent } from '../../events/ownership-transferred.event';
import { ProjectAccessChangedEvent } from '../../events/project-access-changed.event';
import { SharingService, type Sharing } from '../../sharing.service';
import { TransferOwnershipCommand } from './transfer-ownership.command';

/**
 * The new owner must already be a member, signed up: a project never lands in the account
 * of someone who never opened it. Their role becomes direct, so the share link going does
 * not take them away. The project's images count for the new owner's account from now on
 * (they are found by `owner_id`), and its published piece is theirs. A transfer is not
 * refused for the new owner's quota: their changes are, once they are well over (lot 12).
 */
@CommandHandler(TransferOwnershipCommand)
export class TransferOwnershipHandler implements ICommandHandler<TransferOwnershipCommand, Sharing> {
  constructor(
    private readonly dataSource: DataSource,
    private readonly access: ProjectAccessService,
    private readonly sharing: SharingService,
    private readonly events: EventBus,
    private readonly quota: QuotaService,
  ) {}

  async execute(cmd: TransferOwnershipCommand): Promise<Sharing> {
    const { project, user } = await this.access.check(cmd.projectId, cmd.viewer, 'owner');
    const from = user!.id;
    if (cmd.userId === from) throw new ApiError('INVALID_REQUEST', 'You own this project already.');
    await this.dataSource.transaction(async (m) => {
      const target = await m.findOneBy(ProjectMemberEntity, { projectId: project.id, userId: cmd.userId });
      if (!target) throw new ApiError('NOT_FOUND', 'Only a member of the project can become its owner.');
      // Guarded on the owner who asked: two transfers at once cannot both win.
      const moved = await m.update(ProjectEntity, { id: project.id, ownerId: from }, { ownerId: cmd.userId });
      if (!moved.affected) throw new ApiError('OWNER_ONLY', 'Only the owner can do this.');
      await m.update(ProjectMemberEntity, { projectId: project.id, userId: cmd.userId }, { role: 'owner', viaLinkId: null });
      await m.update(ProjectMemberEntity, { projectId: project.id, userId: from }, { role: 'editor', viaLinkId: null });
    });
    // Both storages changed at once: their next write reads them again (lot 12).
    this.quota.forget(from);
    this.quota.forget(cmd.userId);
    this.events.publish(new OwnershipTransferredEvent(project.id, from, cmd.userId));
    this.events.publish(new ProjectAccessChangedEvent(project.id));
    return this.sharing.sharing(project.id);
  }
}
