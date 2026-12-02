import { CommandHandler, type ICommandHandler } from '@nestjs/cqrs';
import { DataSource, IsNull } from 'typeorm';
import { nowIso } from '../../../common/ids';
import { ProjectAccessService } from '../../../projects/project-access.service';
import { ProjectInviteEntity } from '../../entities/project-invite.entity';
import { SharingService, type Sharing } from '../../sharing.service';
import { RevokeInviteCommand } from './revoke-invite.command';

@CommandHandler(RevokeInviteCommand)
export class RevokeInviteHandler implements ICommandHandler<RevokeInviteCommand, Sharing> {
  constructor(
    private readonly dataSource: DataSource,
    private readonly access: ProjectAccessService,
    private readonly sharing: SharingService,
  ) {}

  async execute(cmd: RevokeInviteCommand): Promise<Sharing> {
    const { project } = await this.access.check(cmd.projectId, cmd.viewer, 'owner');
    await this.dataSource.transaction((m) =>
      m.update(ProjectInviteEntity, { id: cmd.inviteId, projectId: project.id, acceptedAt: IsNull() }, { revokedAt: nowIso() }),
    );
    return this.sharing.sharing(project.id);
  }
}
