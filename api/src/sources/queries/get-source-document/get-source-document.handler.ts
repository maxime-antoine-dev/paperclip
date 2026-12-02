import { type IQueryHandler, QueryHandler } from '@nestjs/cqrs';
import type { FileDownload } from '../../../common/file-download';
import { ownSource } from '../../own-source';
import { SourceDocumentsService } from '../../source-documents.service';
import { SourceLibraryService } from '../../source-library.service';
import { GetSourceDocumentQuery } from './get-source-document.query';

@QueryHandler(GetSourceDocumentQuery)
export class GetSourceDocumentHandler implements IQueryHandler<GetSourceDocumentQuery, FileDownload> {
  constructor(
    private readonly library: SourceLibraryService,
    private readonly documents: SourceDocumentsService,
  ) {}

  async execute({ user, sourceId, ifNoneMatch }: GetSourceDocumentQuery): Promise<FileDownload> {
    return this.documents.download(ownSource(await this.library.get(sourceId), user), ifNoneMatch);
  }
}
