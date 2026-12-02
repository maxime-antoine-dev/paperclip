import fsp from 'node:fs/promises';
import path from 'node:path';
import { Inject } from '@nestjs/common';
import { type IQueryHandler, QueryHandler } from '@nestjs/cqrs';
import { DataSource } from 'typeorm';
import { ApiError } from '../../../common/api-error';
import type { FileDownload } from '../../../common/file-download';
import { CONFIG, type Config } from '../../../config/config';
import { ProjectAccessService } from '../../../projects/project-access.service';
import { UploadEntity } from '../../entities/upload.entity';
import { GetImageQuery } from './get-image.query';

/** An image never changes once uploaded, so browsers keep it for a year. */
@QueryHandler(GetImageQuery)
export class GetImageHandler implements IQueryHandler<GetImageQuery, FileDownload> {
  constructor(
    @Inject(CONFIG) private readonly config: Config,
    private readonly dataSource: DataSource,
    private readonly access: ProjectAccessService,
  ) {}

  async execute({ projectId, viewer, fileId }: GetImageQuery): Promise<FileDownload> {
    const { project } = await this.access.check(projectId, viewer, 'viewer');
    const up = await this.dataSource.manager.findOneBy(UploadEntity, { id: fileId, projectId: project.id });
    if (!up) throw new ApiError('NOT_FOUND', 'No such image.');
    const data = await fsp.readFile(path.join(this.config.dataDir, 'uploads', project.id, up.id)).catch(() => null);
    if (!data) throw new ApiError('NOT_FOUND', 'The image file is missing on the server.');
    return {
      status: 200,
      headers: {
        'Content-Type': up.mime,
        'Cache-Control': 'private, max-age=31536000, immutable',
        'Content-Disposition': `inline; filename="${up.name.replace(/"/g, '')}"`,
      },
      body: data,
    };
  }
}
