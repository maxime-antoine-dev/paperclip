import { Inject } from '@nestjs/common';
import { CommandHandler, EventBus, type ICommandHandler } from '@nestjs/cqrs';
import { DataSource } from 'typeorm';
import { ApiError } from '../../../common/api-error';
import { nowIso } from '../../../common/ids';
import { CONFIG, type Config } from '../../../config/config';
import { RANK } from '../../../projects/project-access.service';
import { ProjectsService } from '../../../projects/projects.service';
import { ProjectInviteEntity } from '../../entities/project-invite.entity';
import { ProjectAccessChangedEvent } from '../../events/project-access-changed.event';
import { SharingService } from '../../sharing.service';
import { AcceptInviteCommand } from './accept-invite.command';

/** Only the invited address can accept, and with real email delivery only once it is confirmed. */
@CommandHandler(AcceptInviteCommand)
export class AcceptInviteHandler implements ICommandHandler<AcceptInviteCommand, { projectId: string }> {
  constructor(
    @Inject(CONFIG) private readonly config: Config,
    private readonly dataSource: DataSource,
    private readonly projects: ProjectsService,
    private readonly sharing: SharingService,
    private readonly events: EventBus,
  ) {}

  async execute({ token, user }: AcceptInviteCommand): Promise<{ projectId: string }> {
    const { invite, project, status } = await this.sharing.inviteStatus(token);
    if (status === 'accepted' && invite.acceptedBy === user.id) return { projectId: project.id };
    if (status !== 'pending') throw new ApiError('INVITE_CLOSED', `This invitation was ${status}.`);
    if (user.email.toLowerCase() !== invite.email.toLowerCase()) {
      throw new ApiError('WRONG_ACCOUNT', `This invitation was sent to ${invite.email}. You are signed in as ${user.email}.`);
    }
    if (this.config.smtpUrl && !user.emailVerified) throw new ApiError('EMAIL_NOT_VERIFIED', 'Confirm your email address first.');
    await this.dataSource.transaction(async (m) => {
      const current = await this.projects.member(invite.projectId, user.id, m);
      // A direct invite replaces access that came from a link, and never lowers a role.
      const role = current && RANK[current.role] > RANK[invite.role] ? current.role : invite.role;
      await this.projects.addMember(m, invite.projectId, user.id, role, null);
      await m.update(ProjectInviteEntity, { id: invite.id }, { acceptedAt: nowIso(), acceptedBy: user.id });
    });
    this.events.publish(new ProjectAccessChangedEvent(project.id));
    return { projectId: project.id };
  }
}
