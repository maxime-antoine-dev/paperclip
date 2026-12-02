import { type IQueryHandler, QueryHandler } from '@nestjs/cqrs';
import { ProjectAccessService } from '../../../projects/project-access.service';
import type { PublicationStatus } from '../../dto/publication.dto';
import { PublishingService } from '../../publishing.service';
import { GetPublicationQuery } from './get-publication.query';

/** Every member sees whether the piece is published and where; its owner also sees the sources it would expose. */
@QueryHandler(GetPublicationQuery)
export class GetPublicationHandler implements IQueryHandler<GetPublicationQuery, PublicationStatus> {
  constructor(
    private readonly access: ProjectAccessService,
    private readonly publishing: PublishingService,
  ) {}

  async execute({ projectId, viewer }: GetPublicationQuery): Promise<PublicationStatus> {
    const { project, role } = await this.access.check(projectId, viewer, 'viewer');
    const owner = role === 'owner';
    const privateSources = owner ? await this.publishing.privateSources((await this.publishing.pieceOf(project)).piece) : [];
    return this.publishing.status(await this.publishing.publicationOf(project.id), project, { canPublish: owner, privateSources });
  }
}
