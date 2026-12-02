import { Body, Controller, Delete, Get, Param, Patch, Post, Query } from '@nestjs/common';
import { CommandBus, QueryBus } from '@nestjs/cqrs';
import { ApiBody, ApiCreatedResponse, ApiOkResponse, ApiOperation, ApiQuery, ApiTags } from '@nestjs/swagger';
import { OK, OkDto } from '../common/dto/ok.dto';
import { CurrentUser } from '../common/session/session.decorators';
import type { SessionUser } from '../common/session/session-user';
import { DeletePromptCommand } from './commands/delete-prompt/delete-prompt.command';
import { SavePromptCommand } from './commands/save-prompt/save-prompt.command';
import { PromptListDto, PromptResultDto, SavePromptDto, type PromptDto } from './dto/prompt.dto';
import { ListPromptsQuery } from './queries/list-prompts/list-prompts.query';

/** Writing prompts people write (lot 4). The built-in ones come with the app, from core. */
@ApiTags('Writing')
@Controller('prompts')
export class WritingController {
  constructor(
    private readonly commands: CommandBus,
    private readonly queries: QueryBus,
  ) {}

  @ApiOperation({ summary: 'Your prompts, and with `project`, the ones its members shared with it' })
  @ApiQuery({ name: 'project', required: false })
  @ApiOkResponse({ type: PromptListDto })
  @Get()
  list(@CurrentUser() user: SessionUser, @Query('project') project?: string): Promise<{ prompts: PromptDto[] }> {
    return this.queries.execute(new ListPromptsQuery(user, typeof project === 'string' && project ? project : null));
  }

  @ApiOperation({ summary: 'Write a prompt, private or shared with a project you can edit' })
  @ApiBody({ type: SavePromptDto })
  @ApiCreatedResponse({ type: PromptResultDto })
  @Post()
  create(@CurrentUser() user: SessionUser, @Body() body: Record<string, unknown>): Promise<{ prompt: PromptDto }> {
    return this.commands.execute(new SavePromptCommand(user, null, body));
  }

  @ApiOperation({ summary: 'Change one of your prompts' })
  @ApiBody({ type: SavePromptDto })
  @ApiOkResponse({ type: PromptResultDto })
  @Patch(':pid')
  update(@CurrentUser() user: SessionUser, @Param('pid') pid: string, @Body() body: Record<string, unknown>): Promise<{ prompt: PromptDto }> {
    return this.commands.execute(new SavePromptCommand(user, pid, body));
  }

  @ApiOperation({ summary: 'Delete one of your prompts' })
  @ApiOkResponse({ type: OkDto })
  @Delete(':pid')
  async remove(@CurrentUser() user: SessionUser, @Param('pid') pid: string): Promise<OkDto> {
    await this.commands.execute(new DeletePromptCommand(user, pid));
    return OK;
  }
}
