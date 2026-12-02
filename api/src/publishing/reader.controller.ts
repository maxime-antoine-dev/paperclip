import { Controller, Get, Param, Res } from '@nestjs/common';
import { QueryBus } from '@nestjs/cqrs';
import { ApiOkResponse, ApiOperation, ApiProduces, ApiTags } from '@nestjs/swagger';
import type { Response } from 'express';
import { type FileDownload, sendFile } from '../common/file-download';
import { Viewer } from '../common/session/session.decorators';
import { WithoutTerms } from '../common/session/without-terms.decorator';
import type { Viewer as ViewerType } from '../common/session/session-user';
import { GetPublishedFileQuery } from './queries/get-published-file/get-published-file.query';
import { GetPublishedPageQuery } from './queries/get-published-page/get-published-page.query';

/**
 * Published pieces, for anyone (lot 9). People open <APP_URL>/a/<id>-<slug>: the web server
 * (nginx, or Vite while developing) forwards /a/ here, under /api/a/.
 */
@ApiTags('Publishing')
@Controller('a')
// Anyone may open it, so also someone who has not accepted the terms yet (lot 12).
@WithoutTerms()
export class ReaderController {
  constructor(private readonly queries: QueryBus) {}

  @ApiOperation({ summary: 'A published piece, as a page (410 once unpublished)' })
  @ApiProduces('text/html')
  @ApiOkResponse({ description: 'The page.' })
  @Get(':ref')
  async page(@Param('ref') ref: string, @Viewer() viewer: ViewerType, @Res() res: Response): Promise<void> {
    sendFile(res, await this.queries.execute<GetPublishedPageQuery, FileDownload>(new GetPublishedPageQuery(ref, viewer.user)));
  }

  @ApiOperation({ summary: 'A picture of a published piece' })
  @ApiProduces('image/*')
  @ApiOkResponse({ description: 'The picture.' })
  @Get(':id/:version/:name')
  async file(
    @Param('id') id: string, @Param('version') version: string, @Param('name') name: string, @Viewer() viewer: ViewerType, @Res() res: Response,
  ): Promise<void> {
    sendFile(res, await this.queries.execute<GetPublishedFileQuery, FileDownload>(new GetPublishedFileQuery(id, version, name, viewer.user)));
  }
}
