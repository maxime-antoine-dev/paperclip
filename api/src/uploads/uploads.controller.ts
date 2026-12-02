import { Controller, Get, Param, Post, Res, UploadedFile, UseGuards, UseInterceptors } from '@nestjs/common';
import { CommandBus, QueryBus } from '@nestjs/cqrs';
import { ApiBody, ApiConsumes, ApiCreatedResponse, ApiOkResponse, ApiOperation, ApiProduces, ApiProperty, ApiTags } from '@nestjs/swagger';
import type { Response } from 'express';
import { type FileDownload, sendFile } from '../common/file-download';
import { Viewer } from '../common/session/session.decorators';
import type { Viewer as ViewerType } from '../common/session/session-user';
import { FileUpload, type UploadedFileData } from '../common/uploads/file-upload.interceptor';
import { ProjectRoleGuard } from '../projects/project-role.guard';
import { UploadImageCommand } from './commands/upload-image/upload-image.command';
import type { UploadedImage } from './commands/upload-image/upload-image.handler';
import { GetImageQuery } from './queries/get-image/get-image.query';

class ImageFormDto {
  @ApiProperty({ type: 'string', format: 'binary', description: 'PNG, JPEG, GIF, WebP or AVIF.' }) file!: unknown;
}

class UploadedImageDto {
  @ApiProperty() id!: string;
  @ApiProperty({ description: 'What a capsule stores to show it: `file:<id>`.' }) ref!: string;
  @ApiProperty() name!: string;
}

/** Images in capsules. */
@ApiTags('Uploads')
@Controller('projects/:id/files')
export class UploadsController {
  constructor(
    private readonly commands: CommandBus,
    private readonly queries: QueryBus,
  ) {}

  @ApiOperation({ summary: 'Upload an image (editors)' })
  @ApiConsumes('multipart/form-data')
  @ApiBody({ type: ImageFormDto })
  @ApiCreatedResponse({ type: UploadedImageDto })
  @Post()
  @UseGuards(ProjectRoleGuard('editor'))
  @UseInterceptors(FileUpload('maxUploadBytes', 'Images'))
  upload(@Param('id') id: string, @Viewer() viewer: ViewerType, @UploadedFile() file: UploadedFileData | undefined): Promise<UploadedImage> {
    return this.commands.execute(new UploadImageCommand(id, viewer, file));
  }

  @ApiOperation({ summary: 'An image of the project' })
  @ApiProduces('image/*')
  @ApiOkResponse({ description: 'The image.' })
  @Get(':fileId')
  async image(@Param('id') id: string, @Param('fileId') fileId: string, @Viewer() viewer: ViewerType, @Res() res: Response): Promise<void> {
    sendFile(res, await this.queries.execute<GetImageQuery, FileDownload>(new GetImageQuery(id, viewer, fileId)));
  }
}
