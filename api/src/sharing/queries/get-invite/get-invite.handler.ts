import { type IQueryHandler, QueryHandler } from '@nestjs/cqrs';
import { ProjectsService } from '../../../projects/projects.service';
import { SharingService, type InviteStatus } from '../../sharing.service';
import { GetInviteQuery } from './get-invite.query';

export type InviteInfo = {
  email: string; role: 'editor' | 'viewer'; status: InviteStatus; project: { id: string; title: string }; invitedBy: string | null;
};

@QueryHandler(GetInviteQuery)
export class GetInviteHandler implements IQueryHandler<GetInviteQuery, InviteInfo> {
  constructor(
    private readonly sharing: SharingService,
    private readonly projects: ProjectsService,
  ) {}

  async execute({ token }: GetInviteQuery): Promise<InviteInfo> {
    const { invite, project, status } = await this.sharing.inviteStatus(token);
    const from = await this.projects.user(invite.invitedBy);
    return {
      email: invite.email, role: invite.role, status, project: { id: project.id, title: project.title },
      invitedBy: from?.name || from?.email || null,
    };
  }
}
