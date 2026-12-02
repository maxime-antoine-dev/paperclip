import { type IQueryHandler, QueryHandler } from '@nestjs/cqrs';
import { ApiError } from '../../../common/api-error';
import type { FileDownload } from '../../../common/file-download';
import { ProjectAccessService } from '../../../projects/project-access.service';
import { SourceDocumentsService } from '../../source-documents.service';
import { SourceLibraryService } from '../../source-library.service';
import { GetProjectSourceDocumentQuery } from './get-project-source-document.query';

@QueryHandler(GetProjectSourceDocumentQuery)
export class GetProjectSourceDocumentHandler implements IQueryHandler<GetProjectSourceDocumentQuery, FileDownload> {
  constructor(
    private readonly access: ProjectAccessService,
    private readonly library: SourceLibraryService,
    private readonly documents: SourceDocumentsService,
  ) {}

  async execute({ projectId, viewer, sourceId, ifNoneMatch }: GetProjectSourceDocumentQuery): Promise<FileDownload> {
    const { project } = await this.access.check(projectId, viewer, 'viewer');
    const row = (await this.library.citedBy(project.id, sourceId)) ? await this.library.get(sourceId) : null;
    if (!row) throw new ApiError('NOT_FOUND', 'This project does not cite that source.');
    return this.documents.download(row, ifNoneMatch);
  }
}
