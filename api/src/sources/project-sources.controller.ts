import { Controller, Get, Headers, Param, Res } from '@nestjs/common';
import { QueryBus } from '@nestjs/cqrs';
import { ApiOkResponse, ApiOperation, ApiProduces, ApiTags } from '@nestjs/swagger';
import type { Response } from 'express';
import type { ProjectSource } from '@paperclip/core/sources';
import { type FileDownload, sendFile } from '../common/file-download';
import { Viewer } from '../common/session/session.decorators';
import type { Viewer as ViewerType } from '../common/session/session-user';
import { ProjectSourcesDto } from './dto/source.dto';
import { GetProjectSourceDocumentQuery } from './queries/get-project-source-document/get-project-source-document.query';
import { ListProjectSourcesQuery } from './queries/list-project-sources/list-project-sources.query';

/** The sources a project cites, as its members see them. */
@ApiTags('Sources')
@Controller('projects/:id/sources')
export class ProjectSourcesController {
  constructor(private readonly queries: QueryBus) {}

  @ApiOperation({ summary: "The sources the project's capsules cite, without their owners' notes" })
  @ApiOkResponse({ type: ProjectSourcesDto })
  @Get()
  list(@Param('id') id: string, @Viewer() viewer: ViewerType): Promise<{ sources: ProjectSource[] }> {
    return this.queries.execute(new ListProjectSourcesQuery(id, viewer));
  }

  @ApiOperation({ summary: 'The document of a source the project cites' })
  @ApiProduces('application/octet-stream')
  @ApiOkResponse({ description: 'The document, with an ETag. 304 when the copy the browser has is current.' })
  @Get(':sid/file')
  async file(
    @Param('id') id: string,
    @Param('sid') sid: string,
    @Viewer() viewer: ViewerType,
    @Headers('if-none-match') ifNoneMatch: string | undefined,
    @Res() res: Response,
  ): Promise<void> {
    sendFile(res, await this.queries.execute<GetProjectSourceDocumentQuery, FileDownload>(new GetProjectSourceDocumentQuery(id, viewer, sid, ifNoneMatch)));
  }
}
