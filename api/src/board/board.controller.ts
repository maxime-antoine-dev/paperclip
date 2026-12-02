import { Body, Controller, Get, HttpCode, Param, Post, Query } from '@nestjs/common';
import { CommandBus, QueryBus } from '@nestjs/cqrs';
import { ApiOkResponse, ApiOperation, ApiTags } from '@nestjs/swagger';
import { Viewer } from '../common/session/session.decorators';
import type { Viewer as ViewerType } from '../common/session/session-user';
import { ApplyOpsCommand } from './commands/apply-ops/apply-ops.command';
import type { ApplyOpsResult } from './commands/apply-ops/apply-ops.handler';
import { AppliedOpsDto, ApplyOpsDto, OpsQueryDto, OpsSinceDto } from './dto/ops.dto';
import { GetOpsQuery } from './queries/get-ops/get-ops.query';
import type { OpsSince } from './queries/get-ops/get-ops.handler';

/** The board's change log (README, "How sync works"). */
@ApiTags('Board')
@Controller('projects/:id/ops')
export class BoardController {
  constructor(
    private readonly commands: CommandBus,
    private readonly queries: QueryBus,
  ) {}

  @ApiOperation({ summary: 'Apply changes, then get the ones the client missed (editors)' })
  @ApiOkResponse({ type: AppliedOpsDto })
  @Post()
  @HttpCode(200)
  apply(@Param('id') id: string, @Viewer() viewer: ViewerType, @Body() dto: ApplyOpsDto): Promise<ApplyOpsResult> {
    return this.commands.execute(new ApplyOpsCommand(id, viewer, dto.ops.map((o) => ({ id: o.id, op: o.op })), dto.since));
  }

  @ApiOperation({ summary: 'The changes after a version, or `reset` when the client must reload the board' })
  @ApiOkResponse({ type: OpsSinceDto })
  @Get()
  since(@Param('id') id: string, @Viewer() viewer: ViewerType, @Query() query: OpsQueryDto): Promise<OpsSince> {
    return this.queries.execute(new GetOpsQuery(id, viewer, query.since));
  }
}
