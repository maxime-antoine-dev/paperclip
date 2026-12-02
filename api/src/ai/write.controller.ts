import { Body, Controller, HttpCode, Param, Post } from '@nestjs/common';
import { CommandBus } from '@nestjs/cqrs';
import { ApiBody, ApiOkResponse, ApiOperation, ApiTags } from '@nestjs/swagger';
import { CurrentUser } from '../common/session/session.decorators';
import type { SessionUser } from '../common/session/session-user';
import { WriteAiCommand } from './commands/write-ai/write-ai.command';
import type { WriteAiResult } from './commands/write-ai/write-ai.handler';
import { WriteAiDto, WriteAiResultDto } from './dto/ai.dto';

/** Drafts and checks of the piece with your AI (lot 4): editors of the project only. */
@ApiTags('AI')
@Controller('projects/:id/write')
export class WriteController {
  constructor(private readonly commands: CommandBus) {}

  @ApiOperation({ summary: 'Run a writing prompt on a block or a section: texts or notes to check, as suggestions. Nothing is saved' })
  @ApiBody({ type: WriteAiDto })
  @ApiOkResponse({ type: WriteAiResultDto })
  @HttpCode(200)
  @Post()
  run(@CurrentUser() user: SessionUser, @Param('id') id: string, @Body() body: Record<string, unknown>): Promise<WriteAiResult> {
    return this.commands.execute(new WriteAiCommand(user, id, body));
  }
}
