import { Body, Controller, Delete, Get, Headers, HttpCode, Param, Patch, Post, Put, Query, Res, UploadedFile, UseGuards, UseInterceptors } from '@nestjs/common';
import { CommandBus, QueryBus } from '@nestjs/cqrs';
import { ApiBody, ApiConsumes, ApiCreatedResponse, ApiOkResponse, ApiOperation, ApiProduces, ApiTags } from '@nestjs/swagger';
import type { Request, Response } from 'express';
import type { FriendSource, LibrarySource, Source } from '@paperclip/core/sources';
import { OK, OkDto } from '../common/dto/ok.dto';
import { type FileDownload, sendFile } from '../common/file-download';
import { CurrentUser } from '../common/session/session.decorators';
import type { SessionUser } from '../common/session/session-user';
import { SignedInGuard } from '../common/session/signed-in.guard';
import { FileUpload, type UploadedFileData } from '../common/uploads/file-upload.interceptor';
import { AddSourceCommand } from './commands/add-source/add-source.command';
import { CopyFriendSourceCommand } from './commands/copy-friend-source/copy-friend-source.command';
import { DeleteSourceCommand } from './commands/delete-source/delete-source.command';
import { RemoveSourceFileCommand } from './commands/remove-source-file/remove-source-file.command';
import { SetSourceFileCommand } from './commands/set-source-file/set-source-file.command';
import { UpdateSourceCommand } from './commands/update-source/update-source.command';
import { AddedSourceDto, AddSourceDto, DocumentFormDto, FriendSourcesDto, LibraryDto, SourceResultDto, SourceTextDto, TextSearchDto, UpdateSourceDto } from './dto/source.dto';
import { ReadSourceTextCommand } from './commands/read-source-text/read-source-text.command';
import type { ReadSourceTextResult } from './commands/read-source-text/read-source-text.handler';
import { GetSourceTextQuery } from './queries/get-source-text/get-source-text.query';
import { SearchSourceTextQuery } from './queries/search-source-text/search-source-text.query';
import type { SourceTextView, TextHit } from './text/source-text.types';
import { GetSourceDocumentQuery } from './queries/get-source-document/get-source-document.query';
import { ListFriendSourcesQuery } from './queries/list-friend-sources/list-friend-sources.query';
import { ListSourcesQuery } from './queries/list-sources/list-sources.query';

const isForm = (req: Request) => (req.headers['content-type'] ?? '').startsWith('multipart/form-data');

/** Your source library (lot 2). Nobody else can reach it through these routes. */
@ApiTags('Sources')
@Controller('sources')
export class SourcesController {
  constructor(
    private readonly commands: CommandBus,
    private readonly queries: QueryBus,
  ) {}

  @ApiOperation({ summary: 'Your library, newest first, with the projects that cite each source' })
  @ApiOkResponse({ type: LibraryDto })
  @Get()
  list(@CurrentUser() user: SessionUser): Promise<{ sources: LibrarySource[] }> {
    return this.queries.execute(new ListSourcesQuery(user.id));
  }

  @ApiOperation({ summary: 'Words inside your documents: a passage per source, best first (lot 33)' })
  @ApiOkResponse({ type: TextSearchDto })
  @Get('text-search')
  textSearch(@CurrentUser() user: SessionUser, @Query('q') q: string): Promise<{ hits: TextHit[] }> {
    return this.queries.execute(new SearchSourceTextQuery(user, q));
  }

  @ApiOperation({ summary: 'Where the text of your source\'s document stands: read, why not, or not yet (lot 33)' })
  @ApiOkResponse({ type: SourceTextDto })
  @Get(':sid/text')
  text(@CurrentUser() user: SessionUser, @Param('sid') sid: string): Promise<SourceTextView> {
    return this.queries.execute(new GetSourceTextQuery(user, sid));
  }

  @ApiOperation({ summary: 'Read the text of your source\'s document now, if it was not yet (lot 33)' })
  @ApiOkResponse({ type: SourceTextDto })
  @HttpCode(200)
  @Post(':sid/text')
  async readText(@CurrentUser() user: SessionUser, @Param('sid') sid: string): Promise<SourceTextView> {
    return (await this.commands.execute<ReadSourceTextCommand, ReadSourceTextResult>(new ReadSourceTextCommand(user, sid))).text;
  }

  @ApiOperation({ summary: "Your friends' sources, except the ones they hide from friends: citations only (lot 5)" })
  @ApiOkResponse({ type: FriendSourcesDto })
  @Get('friends')
  friends(@CurrentUser() user: SessionUser): Promise<{ sources: FriendSource[] }> {
    return this.queries.execute(new ListFriendSourcesQuery(user.id));
  }

  @ApiOperation({ summary: "Copy a friend's source into your library, noting whose it was. 200 instead of 201 when you have it already (lot 5)" })
  @ApiCreatedResponse({ type: AddedSourceDto })
  @ApiOkResponse({ type: AddedSourceDto, description: 'You had this source already.' })
  @Post(':sid/copy')
  async copy(@CurrentUser() user: SessionUser, @Param('sid') sid: string, @Res() res: Response): Promise<void> {
    const out = await this.commands.execute<CopyFriendSourceCommand, { source: Source; reused: boolean }>(new CopyFriendSourceCommand(user, sid));
    res.status(out.reused ? 200 : 201).json(out);
  }

  @ApiOperation({ summary: 'Add a source: fields as JSON, or a form with a document. 200 instead of 201 when an existing one is reused' })
  @ApiConsumes('application/json', 'multipart/form-data')
  @ApiBody({ type: AddSourceDto })
  @ApiCreatedResponse({ type: AddedSourceDto })
  @ApiOkResponse({ type: AddedSourceDto, description: 'An existing source was reused.' })
  @Post()
  @UseGuards(SignedInGuard)
  @UseInterceptors(FileUpload('maxDocumentBytes', 'Documents'))
  async add(
    @CurrentUser() user: SessionUser,
    @Body() body: Record<string, unknown>,
    @UploadedFile() file: UploadedFileData | undefined,
    @Res() res: Response,
  ): Promise<void> {
    const out = await this.commands.execute<AddSourceCommand, { source: Source; reused: boolean }>(
      new AddSourceCommand(user, body, isForm(res.req), file),
    );
    res.status(out.reused ? 200 : 201).json(out);
  }

  @ApiOperation({ summary: 'Edit a source of your library' })
  @ApiBody({ type: UpdateSourceDto })
  @ApiOkResponse({ type: SourceResultDto })
  @Patch(':sid')
  update(@CurrentUser() user: SessionUser, @Param('sid') sid: string, @Body() body: Record<string, unknown>): Promise<{ source: Source }> {
    return this.commands.execute(new UpdateSourceCommand(user, sid, body));
  }

  @ApiOperation({ summary: 'Delete a source and its document. Capsules keep a dangling link' })
  @ApiOkResponse({ type: OkDto })
  @Delete(':sid')
  async remove(@CurrentUser() user: SessionUser, @Param('sid') sid: string): Promise<OkDto> {
    await this.commands.execute(new DeleteSourceCommand(user, sid));
    return OK;
  }

  @ApiOperation({ summary: 'Attach or replace the document of a source' })
  @ApiConsumes('multipart/form-data')
  @ApiBody({ type: DocumentFormDto })
  @ApiOkResponse({ type: SourceResultDto })
  @Put(':sid/file')
  @UseGuards(SignedInGuard)
  @UseInterceptors(FileUpload('maxDocumentBytes', 'Documents'))
  setFile(@CurrentUser() user: SessionUser, @Param('sid') sid: string, @UploadedFile() file: UploadedFileData | undefined): Promise<{ source: Source }> {
    return this.commands.execute(new SetSourceFileCommand(user, sid, file));
  }

  @ApiOperation({ summary: 'Remove the document of a source, keeping the source' })
  @ApiOkResponse({ type: SourceResultDto })
  @Delete(':sid/file')
  removeFile(@CurrentUser() user: SessionUser, @Param('sid') sid: string): Promise<{ source: Source }> {
    return this.commands.execute(new RemoveSourceFileCommand(user, sid));
  }

  @ApiOperation({ summary: 'The document of a source: inline when the browser can show it safely, otherwise a download' })
  @ApiProduces('application/octet-stream')
  @ApiOkResponse({ description: 'The document, with an ETag. 304 when the copy the browser has is current.' })
  @Get(':sid/file')
  async file(
    @CurrentUser() user: SessionUser,
    @Param('sid') sid: string,
    @Headers('if-none-match') ifNoneMatch: string | undefined,
    @Res() res: Response,
  ): Promise<void> {
    sendFile(res, await this.queries.execute<GetSourceDocumentQuery, FileDownload>(new GetSourceDocumentQuery(user, sid, ifNoneMatch)));
  }
}
