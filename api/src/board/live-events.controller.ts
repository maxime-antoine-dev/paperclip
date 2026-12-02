import { Controller, type MessageEvent, Param, Sse } from '@nestjs/common';
import { QueryBus } from '@nestjs/cqrs';
import { ApiOkResponse, ApiOperation, ApiProduces, ApiTags } from '@nestjs/swagger';
import { interval, map, merge, Observable, of } from 'rxjs';
import { LiveEventsService } from '../live-events/live-events.service';
import type { ProjectEvent } from '../live-events/project-event';
import { Viewer } from '../common/session/session.decorators';
import type { Viewer as ViewerType } from '../common/session/session-user';
import { GetBoardVersionQuery } from './queries/get-board-version/get-board-version.query';

/** Keeps proxies from closing a quiet stream. */
const PING_MS = 25_000;

const toMessage = (e: ProjectEvent): MessageEvent => ({ type: e.type, data: JSON.stringify(e) });

/**
 * Server-Sent Events for an open board: `version` first, then whatever happens to the
 * project. A transport route: it needs the live events emitter, not a bus round trip per
 * event, so it is allowed to import it (eslint.config.mjs).
 */
@ApiTags('Board')
@Controller('projects/:id/events')
export class LiveEventsController {
  constructor(
    private readonly queries: QueryBus,
    private readonly live: LiveEventsService,
  ) {}

  @ApiOperation({ summary: 'Live events of a project (text/event-stream): version, meta, access, sources, deleted, ping' })
  @ApiProduces('text/event-stream')
  @ApiOkResponse({ description: 'An endless event stream.' })
  @Sse()
  async events(@Param('id') id: string, @Viewer() viewer: ViewerType): Promise<Observable<MessageEvent>> {
    const { projectId, version } = await this.queries.execute<GetBoardVersionQuery, { projectId: string; version: number }>(
      new GetBoardVersionQuery(id, viewer),
    );
    const changes = new Observable<MessageEvent>((subscriber) =>
      this.live.subscribe(projectId, (e) => subscriber.next(toMessage(e))),
    );
    const pings = interval(PING_MS).pipe(map((): MessageEvent => ({ type: 'ping', data: '' })));
    return merge(of(toMessage({ type: 'version', version })), changes, pings);
  }
}
