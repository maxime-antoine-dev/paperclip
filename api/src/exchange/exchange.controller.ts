import { Body, Controller, Get, Param, Post, Query, Res } from '@nestjs/common';
import { CommandBus, QueryBus } from '@nestjs/cqrs';
import { ApiBody, ApiCreatedResponse, ApiOkResponse, ApiOperation, ApiTags } from '@nestjs/swagger';
import type { Response } from 'express';
import type { ImportResult } from '@paperclip/core/exchange';
import { CurrentUser, Viewer } from '../common/session/session.decorators';
import type { SessionUser, Viewer as ViewerType } from '../common/session/session-user';
import { ApplyImportCommand } from './commands/apply-import/apply-import.command';
import { ApplyImportDto, ImportResultDto, LibraryExportQueryDto } from './dto/exchange.dto';
import { ExportLibraryQuery } from './queries/export-library/export-library.query';
import { ExportProjectQuery } from './queries/export-project/export-project.query';
import type { ProjectExport } from './queries/export-project/export-project.handler';

const today = () => new Date().toISOString().slice(0, 10);

/** JSON files in and out: board files, library files, and imports from a conversation (lot 2). */
@ApiTags('Import and export')
@Controller()
export class ExchangeController {
  constructor(
    private readonly commands: CommandBus,
    private readonly queries: QueryBus,
  ) {}

  @ApiOperation({ summary: 'Apply an import preview: sources to the library, topics and capsules to a project or a new one' })
  @ApiBody({ type: ApplyImportDto })
  @ApiCreatedResponse({ type: ImportResultDto })
  @Post('import')
  apply(@CurrentUser() user: SessionUser, @Viewer() viewer: ViewerType, @Body() body: Record<string, unknown>): Promise<ImportResult> {
    return this.commands.execute(new ApplyImportCommand(user, viewer, body));
  }

  @ApiOperation({ summary: 'Download a project as a board file (format version 2, with the sources it cites)' })
  @ApiOkResponse({ description: 'A paperclip-board file.', schema: { type: 'object', additionalProperties: true } })
  @Get('projects/:id/export')
  async project(@Param('id') id: string, @Viewer() viewer: ViewerType, @Res({ passthrough: true }) res: Response): Promise<Record<string, unknown>> {
    const out = await this.queries.execute<ExportProjectQuery, ProjectExport>(new ExportProjectQuery(id, viewer));
    res.setHeader('Content-Disposition', `attachment; filename="${out.fileName}"`);
    return out.body;
  }

  @ApiOperation({ summary: 'Download your library, or some of it, as a paperclip-library file' })
  @ApiOkResponse({ description: 'A paperclip-library file.', schema: { type: 'object', additionalProperties: true } })
  @Get('sources/export')
  async library(@CurrentUser() user: SessionUser, @Query() query: LibraryExportQueryDto, @Res({ passthrough: true }) res: Response): Promise<unknown> {
    const ids = (query.ids ?? '').split(',').filter(Boolean);
    const out: unknown = await this.queries.execute(new ExportLibraryQuery(user.id, ids));
    res.setHeader('Content-Disposition', `attachment; filename="paperclip-library-${today()}.json"`);
    return out;
  }
}
