import { Logger } from '@nestjs/common';
import { EventsHandler, type IEventHandler } from '@nestjs/cqrs';
import { ProjectDeletedEvent } from '../../projects/events/project-deleted.event';
import { PublishingService } from '../publishing.service';

/** A deleted project's piece comes down with it: its page answers 410 and its files go. */
@EventsHandler(ProjectDeletedEvent)
export class UnpublishDeletedProjectHandler implements IEventHandler<ProjectDeletedEvent> {
  private readonly log = new Logger('Publishing');

  constructor(private readonly publishing: PublishingService) {}

  async handle({ projectId }: ProjectDeletedEvent): Promise<void> {
    try {
      // After any publish of it still running, which fails anyway: the project is deleted.
      await this.publishing.exclusive(projectId, () => this.publishing.unpublish(projectId), true);
    } catch (e) {
      // The page already answers 410 (the project is deleted); only the files may stay.
      this.log.error(`Could not unpublish the piece of a deleted project: ${e instanceof Error ? e.message : String(e)}`);
    }
  }
}
