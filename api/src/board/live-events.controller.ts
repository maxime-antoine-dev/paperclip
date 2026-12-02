import { Controller, type MessageEvent, Param, Sse } from '@nestjs/common';
import { QueryBus } from '@nestjs/cqrs';
import { ApiOkResponse, ApiOperation, ApiProduces, ApiTags } from '@nestjs/swagger';
import { interval, map, merge, Observable, of } from 'rxjs';
import { serverId } from '../common/ids';
import { LiveEventsService } from '../live-events/live-events.service';
import type { ProjectEvent } from '../live-events/project-event';
import { Viewer } from '../common/session/session.decorators';
import type { Viewer as ViewerType } from '../common/session/session-user';
import { GetBoardVersionQuery } from './queries/get-board-version/get-board-version.query';

/** Keeps proxies from closing a quiet stream. */
const PING_MS = 25_000;

const toMessage = (e: ProjectEvent): MessageEvent => ({ type: e.type, data: JSON.stringify(e) });

/**
 * Server-Sent Events for an open board: `hello` and `version` first, then whatever happens
 * to the project. A transport route: it needs the live events emitter, not a bus round trip
 * per event, so it is allowed to import it (eslint.config.mjs). It also says who is on the
 * board while the stream is open (presence, lot 5), since only it knows when a stream ends.
 */
@ApiTags('Board')
@Controller('projects/:id/events')
export class LiveEventsController {
  constructor(
    private readonly queries: QueryBus,
    private readonly live: LiveEventsService,
  ) {}

  @ApiOperation({ summary: 'Live events of a project (text/event-stream): hello, version, presence, meta, access, sources, comments, deleted, ping' })
  @ApiProduces('text/event-stream')
  @ApiOkResponse({ description: 'An endless event stream.' })
  @Sse()
  async events(@Param('id') id: string, @Viewer() viewer: ViewerType): Promise<Observable<MessageEvent>> {
    const { projectId, version } = await this.queries.execute<GetBoardVersionQuery, { projectId: string; version: number }>(
      new GetBoardVersionQuery(id, viewer),
    );
    // Presence (lot 5): someone signed in is on the board while their stream is open.
    const connection = serverId('cx');
    const user = viewer.user ? { id: viewer.user.id, name: viewer.user.name || 'Someone' } : null;
    const changes = new Observable<MessageEvent>((subscriber) => {
      const stop = this.live.subscribe(projectId, (e) => subscriber.next(toMessage(e)));
      if (user) this.live.join(projectId, connection, user);
      else subscriber.next(toMessage({ type: 'presence', people: this.live.people(projectId) }));
      return () => {
        stop();
        if (user) this.live.leave(projectId, connection);
      };
    });
    const pings = interval(PING_MS).pipe(map((): MessageEvent => ({ type: 'ping', data: '' })));
    return merge(of(toMessage({ type: 'hello', connection }), toMessage({ type: 'version', version })), changes, pings);
  }
}
