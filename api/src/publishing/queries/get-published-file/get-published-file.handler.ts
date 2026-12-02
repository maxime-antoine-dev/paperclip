import { type IQueryHandler, QueryHandler } from '@nestjs/cqrs';
import { DataSource } from 'typeorm';
import { ApiError } from '../../../common/api-error';
import type { FileDownload } from '../../../common/file-download';
import { ProjectEntity } from '../../../projects/entities/project.entity';
import { PublicationEntity } from '../../entities/publication.entity';
import { FILE_TYPES, PublicationFilesService } from '../../publication-files.service';
import { PublishingService } from '../../publishing.service';
import { GetPublishedFileQuery } from './get-published-file.query';

/**
 * A picture of a published piece, while it is published, at the version the page names or
 * the one before: a reader with the page open when the owner publishes again keeps its
 * pictures.
 */
@QueryHandler(GetPublishedFileQuery)
export class GetPublishedFileHandler implements IQueryHandler<GetPublishedFileQuery, FileDownload> {
  constructor(
    private readonly dataSource: DataSource,
    private readonly files: PublicationFilesService,
    private readonly publishing: PublishingService,
  ) {}

  async execute({ id, version, name, user }: GetPublishedFileQuery): Promise<FileDownload> {
    const missing = new ApiError('NOT_FOUND', 'No such picture.');
    if (!/^[a-z0-9]{12}$/.test(id) || !/^\d{1,9}$/.test(version)) throw missing;
    const row = await this.dataSource.manager.findOneBy(PublicationEntity, { id });
    const v = Number(version);
    if (!row || !row.snapshot || row.removedAt || (v !== row.version && v !== row.version - 1)) throw missing;
    if ((await this.publishing.readable(row, user)) !== 'yes') throw missing;
    const project = await this.dataSource.manager.findOneBy(ProjectEntity, { id: row.projectId });
    if (!project || project.deletedAt) throw missing;
    const body = await this.files.read(row.id, v, name);
    if (!body) throw missing;
    return {
      status: 200,
      headers: {
        'Content-Type': FILE_TYPES[name.split('.').pop()!],
        // A version's files never change, but an unpublished piece's should not linger.
        // Lot 5: a friends piece's pictures stay in the reader's own browser cache.
        'Cache-Control': `${row.audience === 'friends' ? 'private' : 'public'}, max-age=3600`,
        ...(row.audience === 'public' ? {} : { 'X-Robots-Tag': 'noindex' }),
      },
      body,
    };
  }
}
