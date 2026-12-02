import { Controller, Delete, Get, Param } from '@nestjs/common';
import { CommandBus, QueryBus } from '@nestjs/cqrs';
import { ApiOkResponse, ApiOperation, ApiTags } from '@nestjs/swagger';
import { OK, OkDto } from '../common/dto/ok.dto';
import { CurrentUser } from '../common/session/session.decorators';
import { WithoutTerms } from '../common/session/without-terms.decorator';
import type { SessionUser } from '../common/session/session-user';
import { DisconnectAppCommand } from './commands/disconnect-app/disconnect-app.command';
import { ConnectedAppsDto } from './dto/apps.dto';
import type { ConnectedApps } from './queries/list-apps/list-apps.handler';
import { ListAppsQuery } from './queries/list-apps/list-apps.query';

/** The AI apps connected to your account over MCP (lot 3). The connector itself is /api/mcp. */
@ApiTags('AI')
@Controller('apps')
// Seeing and cutting off the apps that act for you stays open before accepting new terms (lot 12).
@WithoutTerms()
export class AppsController {
  constructor(
    private readonly commands: CommandBus,
    private readonly queries: QueryBus,
  ) {}

  @ApiOperation({ summary: 'The AI apps connected to your account, and the address to connect one' })
  @ApiOkResponse({ type: ConnectedAppsDto })
  @Get()
  list(@CurrentUser() user: SessionUser): Promise<ConnectedApps> {
    return this.queries.execute(new ListAppsQuery(user.id));
  }

  @ApiOperation({ summary: 'Disconnect an AI app: its access ends at once' })
  @ApiOkResponse({ type: OkDto })
  @Delete(':clientId')
  async disconnect(@CurrentUser() user: SessionUser, @Param('clientId') clientId: string): Promise<OkDto> {
    await this.commands.execute(new DisconnectAppCommand(user.id, clientId));
    return OK;
  }
}
