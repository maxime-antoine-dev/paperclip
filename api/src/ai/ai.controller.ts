import { Body, Controller, Delete, Get, Param, Patch, Post, Res } from '@nestjs/common';
import { CommandBus, QueryBus } from '@nestjs/cqrs';
import { ApiBody, ApiCreatedResponse, ApiOkResponse, ApiOperation, ApiTags } from '@nestjs/swagger';
import type { Response } from 'express';
import { OK, OkDto } from '../common/dto/ok.dto';
import { CurrentUser } from '../common/session/session.decorators';
import type { SessionUser } from '../common/session/session-user';
import type { AiConnectionView } from './connection-view';
import { AddConnectionCommand } from './commands/add-connection/add-connection.command';
import type { AddedConnection } from './commands/add-connection/add-connection.handler';
import { ChartAiCommand } from './commands/chart-ai/chart-ai.command';
import type { ChartAiResult } from './commands/chart-ai/chart-ai.handler';
import { FormatSourceCommand } from './commands/format-source/format-source.command';
import type { FormattedSource } from './commands/format-source/format-source.handler';
import { RemoveConnectionCommand } from './commands/remove-connection/remove-connection.command';
import { UpdateConnectionCommand } from './commands/update-connection/update-connection.command';
import {
  AddConnectionDto, AddedConnectionDto, AiSettingsDto, ChartAiDto, ChartAiResultDto, ConnectionResultDto, FormatSourceDto, FormattedSourceDto, ModelsDto,
  UpdateConnectionDto,
} from './dto/ai.dto';
import { ListConnectionsQuery } from './queries/list-connections/list-connections.query';
import type { AiSettings } from './queries/list-connections/list-connections.handler';
import { ListModelsQuery } from './queries/list-models/list-models.query';

/** Your AI connections, formatting a source (lot 3) and chart help (lot 8). Keys come in, never go out. */
@ApiTags('AI')
@Controller('ai')
export class AiController {
  constructor(
    private readonly commands: CommandBus,
    private readonly queries: QueryBus,
  ) {}

  @ApiOperation({ summary: 'Your AI connections, and whether this server offers Ollama' })
  @ApiOkResponse({ type: AiSettingsDto })
  @Get('connections')
  list(@CurrentUser() user: SessionUser): Promise<AiSettings> {
    return this.queries.execute(new ListConnectionsQuery(user.id));
  }

  @ApiOperation({ summary: 'Connect an AI: the key is checked with the provider, then saved sealed' })
  @ApiBody({ type: AddConnectionDto })
  @ApiCreatedResponse({ type: AddedConnectionDto })
  @Post('connections')
  async add(@CurrentUser() user: SessionUser, @Body() body: Record<string, unknown>, @Res() res: Response): Promise<void> {
    res.status(201).json(await this.commands.execute<AddConnectionCommand, AddedConnection>(new AddConnectionCommand(user, body)));
  }

  @ApiOperation({ summary: 'Pick another model, make it the default, or replace its key' })
  @ApiBody({ type: UpdateConnectionDto })
  @ApiOkResponse({ type: ConnectionResultDto })
  @Patch('connections/:cid')
  update(@CurrentUser() user: SessionUser, @Param('cid') cid: string, @Body() body: Record<string, unknown>): Promise<{ connection: AiConnectionView }> {
    return this.commands.execute(new UpdateConnectionCommand(user, cid, body));
  }

  @ApiOperation({ summary: 'Remove a connection and its key' })
  @ApiOkResponse({ type: OkDto })
  @Delete('connections/:cid')
  async remove(@CurrentUser() user: SessionUser, @Param('cid') cid: string): Promise<OkDto> {
    await this.commands.execute(new RemoveConnectionCommand(user, cid));
    return OK;
  }

  @ApiOperation({ summary: 'The chat models a connection can use, asked of its provider' })
  @ApiOkResponse({ type: ModelsDto })
  @Get('connections/:cid/models')
  models(@CurrentUser() user: SessionUser, @Param('cid') cid: string): Promise<{ models: string[] }> {
    return this.queries.execute(new ListModelsQuery(user.id, cid));
  }

  @ApiOperation({ summary: "The models of this server's Ollama, before connecting it" })
  @ApiOkResponse({ type: ModelsDto })
  @Get('ollama/models')
  ollamaModels(@CurrentUser() user: SessionUser): Promise<{ models: string[] }> {
    return this.queries.execute(new ListModelsQuery(user.id, null));
  }

  @ApiOperation({ summary: 'Citation fields for a pasted reference, a link, or one of your sources. Nothing is saved' })
  @ApiBody({ type: FormatSourceDto })
  @ApiOkResponse({ type: FormattedSourceDto })
  @Post('format-source')
  async format(@CurrentUser() user: SessionUser, @Body() body: Record<string, unknown>, @Res() res: Response): Promise<void> {
    res.status(200).json(await this.commands.execute<FormatSourceCommand, FormattedSource>(new FormatSourceCommand(user, body)));
  }

  @ApiOperation({ summary: 'Charts that suit some data, or a chart changed as asked in words. The AI sees a summary, never the file. Nothing is saved' })
  @ApiBody({ type: ChartAiDto })
  @ApiOkResponse({ type: ChartAiResultDto })
  @Post('chart')
  async chart(@CurrentUser() user: SessionUser, @Body() body: Record<string, unknown>, @Res() res: Response): Promise<void> {
    res.status(200).json(await this.commands.execute<ChartAiCommand, ChartAiResult>(new ChartAiCommand(user, body)));
  }
}
