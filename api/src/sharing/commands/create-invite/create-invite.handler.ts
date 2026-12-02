import { CommandHandler, type ICommandHandler } from '@nestjs/cqrs';
import { ApiError } from '../../../common/api-error';
import { ProjectAccessService } from '../../../projects/project-access.service';
import { SharingService, sharedRole, type Sharing } from '../../sharing.service';
import { CreateInviteCommand } from './create-invite.command';

const EMAIL_RE = /^[^\s@]{1,64}@[^\s@]{1,255}\.[^\s@]{2,}$/;

@CommandHandler(CreateInviteCommand)
export class CreateInviteHandler implements ICommandHandler<CreateInviteCommand, Sharing & { inviteLink: string | null }> {
  constructor(
    private readonly access: ProjectAccessService,
    private readonly sharing: SharingService,
  ) {}

  async execute(cmd: CreateInviteCommand): Promise<Sharing & { inviteLink: string | null }> {
    const { project, user } = await this.access.check(cmd.projectId, cmd.viewer, 'owner');
    const email = typeof cmd.email === 'string' ? cmd.email.trim().toLowerCase() : '';
    if (!EMAIL_RE.test(email)) throw new ApiError('INVALID_REQUEST', 'Enter a valid email address.');
    const role = sharedRole(cmd.role ?? 'editor');
    if ((await this.sharing.sharing(project.id)).members.some((m) => m.email.toLowerCase() === email && !m.viaLink)) {
      throw new ApiError('ALREADY_MEMBER', 'This person already has access.');
    }
    const inviteLink = await this.sharing.invite(project, email, role, user!);
    return { ...(await this.sharing.sharing(project.id)), inviteLink };
  }
}
