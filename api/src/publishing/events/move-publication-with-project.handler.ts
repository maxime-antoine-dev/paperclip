import { Logger } from '@nestjs/common';
import { EventsHandler, type IEventHandler } from '@nestjs/cqrs';
import { DataSource } from 'typeorm';
import { OwnershipTransferredEvent } from '../../sharing/events/ownership-transferred.event';

/**
 * A project's new owner owns its published piece too (lot 5): they can unpublish it, a
 * piece for friends is for their friends, and it names them.
 */
@EventsHandler(OwnershipTransferredEvent)
export class MovePublicationWithProjectHandler implements IEventHandler<OwnershipTransferredEvent> {
  private readonly log = new Logger('Publishing');

  constructor(private readonly dataSource: DataSource) {}

  async handle({ projectId }: OwnershipTransferredEvent): Promise<void> {
    try {
      // The project's owner as it is now, not as the event says: two transfers in a row
      // cannot leave the piece with the one in between.
      await this.dataSource.transaction((m) => m.query(
        'update publication set owner_id = (select owner_id from project where id = ?) where project_id = ?',
        [projectId, projectId],
      ));
    } catch (e) {
      this.log.error(`The published piece of project ${projectId} could not move to its new owner: ${e instanceof Error ? e.message : String(e)}`);
    }
  }
}
