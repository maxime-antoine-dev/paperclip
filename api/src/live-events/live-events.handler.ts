import { EventsHandler, type IEventHandler } from '@nestjs/cqrs';
import { BoardChangedEvent } from '../board/events/board-changed.event';
import { CommentsChangedEvent } from '../comments/events/comments-changed.event';
import { AppAtWorkEvent } from '../mcp/events/app-at-work.event';
import { ProjectDeletedEvent } from '../projects/events/project-deleted.event';
import { ProjectRenamedEvent } from '../projects/events/project-renamed.event';
import { ProjectAccessChangedEvent } from '../sharing/events/project-access-changed.event';
import { CitedSourcesChangedEvent } from '../sources/events/cited-sources-changed.event';
import { LiveEventsService } from './live-events.service';

type ProjectDomainEvent =
  | BoardChangedEvent
  | ProjectRenamedEvent
  | ProjectDeletedEvent
  | ProjectAccessChangedEvent
  | CitedSourcesChangedEvent
  | CommentsChangedEvent
  | AppAtWorkEvent;

/** Tells open boards what changed, from the domain events the command handlers publish. */
@EventsHandler(BoardChangedEvent, ProjectRenamedEvent, ProjectDeletedEvent, ProjectAccessChangedEvent, CitedSourcesChangedEvent, CommentsChangedEvent, AppAtWorkEvent)
export class LiveEventsHandler implements IEventHandler<ProjectDomainEvent> {
  constructor(private readonly live: LiveEventsService) {}

  handle(event: ProjectDomainEvent): void {
    if (event instanceof BoardChangedEvent) this.live.publish(event.projectId, { type: 'version', version: event.version });
    else if (event instanceof ProjectRenamedEvent) this.live.publish(event.projectId, { type: 'meta' });
    else if (event instanceof ProjectDeletedEvent) this.live.publish(event.projectId, { type: 'deleted' });
    else if (event instanceof ProjectAccessChangedEvent) this.live.publish(event.projectId, { type: 'access' });
    else if (event instanceof CommentsChangedEvent) this.live.publish(event.projectId, { type: 'comments' });
    else if (event instanceof AppAtWorkEvent) this.live.appAt(event.projectId, event.appId, event.appName);
    else for (const pid of event.projectIds) this.live.publish(pid, { type: 'sources' });
  }
}
