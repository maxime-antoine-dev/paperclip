import { Body, Controller, HttpCode, Param, Post } from '@nestjs/common';
import { CommandBus } from '@nestjs/cqrs';
import { ApiOkResponse, ApiOperation, ApiTags } from '@nestjs/swagger';
import { Viewer } from '../common/session/session.decorators';
import type { Viewer as ViewerType } from '../common/session/session-user';
import { UndoAppRunsCommand } from './commands/undo-app-runs/undo-app-runs.command';
import type { UndoAppRunsResult } from './commands/undo-app-runs/undo-app-runs.handler';
import { UndoAppRunsDto, UndoAppRunsResultDto } from './dto/app-runs.dto';

/** Undoing what AI apps changed on a board (lot 30), from the project's activity. */
@ApiTags('AI apps')
@Controller('projects/:id/app-runs')
export class AppRunsController {
  constructor(private readonly commands: CommandBus) {}

  @ApiOperation({ summary: 'Undo changes made by AI apps, keeping what was changed again since (editor)' })
  @ApiOkResponse({ type: UndoAppRunsResultDto })
  @HttpCode(200)
  @Post('undo')
  undo(@Param('id') id: string, @Viewer() viewer: ViewerType, @Body() dto: UndoAppRunsDto): Promise<UndoAppRunsResult> {
    return this.commands.execute(new UndoAppRunsCommand(id, viewer, dto.runs));
  }
}
