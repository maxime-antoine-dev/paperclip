import { CommandHandler, type ICommandHandler } from '@nestjs/cqrs';
import { DataSource } from 'typeorm';
import { ApiError } from '../../../common/api-error';
import { ProjectAccessService } from '../../../projects/project-access.service';
import { ProjectInviteEntity } from '../../entities/project-invite.entity';
import { SharingService, type Sharing } from '../../sharing.service';
import { ResendInviteCommand } from './resend-invite.command';

/** Sends a fresh invitation to the same address, which replaces the pending one. */
@CommandHandler(ResendInviteCommand)
export class ResendInviteHandler implements ICommandHandler<ResendInviteCommand, Sharing & { inviteLink: string | null }> {
  constructor(
    private readonly dataSource: DataSource,
    private readonly access: ProjectAccessService,
    private readonly sharing: SharingService,
  ) {}

  async execute(cmd: ResendInviteCommand): Promise<Sharing & { inviteLink: string | null }> {
    const { project, user } = await this.access.check(cmd.projectId, cmd.viewer, 'owner');
    const inv = await this.dataSource.manager.findOneBy(ProjectInviteEntity, { id: cmd.inviteId, projectId: project.id });
    if (!inv || inv.acceptedAt || inv.revokedAt) throw new ApiError('NOT_FOUND', 'This invitation is no longer pending.');
    const inviteLink = await this.sharing.invite(project, inv.email, inv.role, user!);
    return { ...(await this.sharing.sharing(project.id)), inviteLink };
  }
}
