import { Inject } from '@nestjs/common';
import { type IQueryHandler, QueryHandler } from '@nestjs/cqrs';
import { DataSource } from 'typeorm';
import { ApiError } from '../../../common/api-error';
import type { FileDownload } from '../../../common/file-download';
import { CONFIG, type Config } from '../../../config/config';
import { ProjectEntity } from '../../../projects/entities/project.entity';
import { PublicationEntity } from '../../entities/publication.entity';
import { FILE_TYPES, PublicationFilesService } from '../../publication-files.service';
import { GetPublishedFileQuery } from './get-published-file.query';

/**
 * A picture of a published piece, while it is published, at the version the page names or
 * the one before: a reader with the page open when the owner publishes again keeps its
 * pictures.
 */
@QueryHandler(GetPublishedFileQuery)
export class GetPublishedFileHandler implements IQueryHandler<GetPublishedFileQuery, FileDownload> {
  constructor(
    @Inject(CONFIG) private readonly config: Config,
    private readonly dataSource: DataSource,
    private readonly files: PublicationFilesService,
  ) {}

  async execute({ id, version, name }: GetPublishedFileQuery): Promise<FileDownload> {
    const missing = new ApiError('NOT_FOUND', 'No such picture.');
    if (!this.config.publishing || !/^[a-z0-9]{12}$/.test(id) || !/^\d{1,9}$/.test(version)) throw missing;
    const row = await this.dataSource.manager.findOneBy(PublicationEntity, { id });
    const v = Number(version);
    if (!row || !row.snapshot || (v !== row.version && v !== row.version - 1)) throw missing;
    const project = await this.dataSource.manager.findOneBy(ProjectEntity, { id: row.projectId });
    if (!project || project.deletedAt) throw missing;
    const body = await this.files.read(row.id, v, name);
    if (!body) throw missing;
    return {
      status: 200,
      headers: {
        'Content-Type': FILE_TYPES[name.split('.').pop()!],
        // A version's files never change, but an unpublished piece's should not linger.
        'Cache-Control': 'public, max-age=3600',
        ...(row.audience === 'public' ? {} : { 'X-Robots-Tag': 'noindex' }),
      },
      body,
    };
  }
}
