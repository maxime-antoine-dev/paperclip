import { CommandHandler, EventBus, type ICommandHandler } from '@nestjs/cqrs';
import { DataSource } from 'typeorm';
import type { Role } from '@paperclip/core/model';
import { ApiError } from '../../../common/api-error';
import { ProjectAccessService } from '../../../projects/project-access.service';
import { ProjectsService } from '../../../projects/projects.service';
import { ProjectAccessChangedEvent } from '../../events/project-access-changed.event';
import { JoinViaLinkCommand } from './join-via-link.command';

/** Adds the person through the link. People invited directly keep the access they had. */
@CommandHandler(JoinViaLinkCommand)
export class JoinViaLinkHandler implements ICommandHandler<JoinViaLinkCommand, { projectId: string; role: Role }> {
  constructor(
    private readonly dataSource: DataSource,
    private readonly access: ProjectAccessService,
    private readonly projects: ProjectsService,
    private readonly events: EventBus,
  ) {}

  async execute({ token, user }: JoinViaLinkCommand): Promise<{ projectId: string; role: Role }> {
    const link = await this.access.activeLink(token);
    if (!link) throw new ApiError('NOT_FOUND', 'This link was turned off or never existed.');
    const role = await this.dataSource.transaction(async (m): Promise<Role> => {
      const current = await this.projects.member(link.projectId, user.id, m);
      if (current && !current.viaLinkId) return current.role;
      await this.projects.addMember(m, link.projectId, user.id, link.role, link.id);
      return link.role;
    });
    this.events.publish(new ProjectAccessChangedEvent(link.projectId));
    return { projectId: link.projectId, role };
  }
}
