import { Controller, Get, Param } from '@nestjs/common';
import { QueryBus } from '@nestjs/cqrs';
import { ApiOkResponse, ApiOperation, ApiTags } from '@nestjs/swagger';
import { Viewer } from '../common/session/session.decorators';
import type { Viewer as ViewerType } from '../common/session/session-user';
import type { ActivityItem } from './activity.types';
import { ActivityDto } from './dto/activity.dto';
import { GetActivityQuery } from './queries/get-activity/get-activity.query';

/** A project's activity (lot 5). */
@ApiTags('Activity')
@Controller('projects/:id/activity')
export class ActivityController {
  constructor(private readonly queries: QueryBus) {}

  @ApiOperation({ summary: 'Recent activity, newest first: board changes grouped by person and time, comments, members joining, publishing (viewer)' })
  @ApiOkResponse({ type: ActivityDto })
  @Get()
  activity(@Param('id') id: string, @Viewer() viewer: ViewerType): Promise<{ items: ActivityItem[] }> {
    return this.queries.execute(new GetActivityQuery(id, viewer));
  }
}
