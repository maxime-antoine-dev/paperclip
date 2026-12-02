import { CommandHandler, type ICommandHandler } from '@nestjs/cqrs';
import { ProjectAccessService } from '../../../projects/project-access.service';
import type { PublicationStatus } from '../../dto/publication.dto';
import { PublishingService } from '../../publishing.service';
import { UnpublishCommand } from './unpublish.command';

/**
 * Unpublishing, by the owner, even with publishing turned off since: the snapshot and its
 * files go, the address answers 410, and publishing again brings it back at the same address.
 */
@CommandHandler(UnpublishCommand)
export class UnpublishHandler implements ICommandHandler<UnpublishCommand, PublicationStatus> {
  constructor(
    private readonly access: ProjectAccessService,
    private readonly publishing: PublishingService,
  ) {}

  async execute({ projectId, user }: UnpublishCommand): Promise<PublicationStatus> {
    const { project } = await this.access.check(projectId, { user, shareToken: null }, 'owner');
    const after = await this.publishing.exclusive(project.id, () => this.publishing.unpublish(project.id), true);
    // The dialog stays open, ready to publish again: it keeps its warning.
    const privateSources = await this.publishing.privateSources((await this.publishing.pieceOf(project)).piece);
    return this.publishing.status(after, project, { canPublish: true, privateSources });
  }
}
