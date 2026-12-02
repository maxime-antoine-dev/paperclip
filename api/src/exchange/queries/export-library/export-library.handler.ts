import { type IQueryHandler, QueryHandler } from '@nestjs/cqrs';
import { libraryExport } from '@paperclip/core/exchange';
import { nowIso } from '../../../common/ids';
import { SourceLibraryService } from '../../../sources/source-library.service';
import { ExportLibraryQuery } from './export-library.query';

@QueryHandler(ExportLibraryQuery)
export class ExportLibraryHandler implements IQueryHandler<ExportLibraryQuery, ReturnType<typeof libraryExport>> {
  constructor(private readonly library: SourceLibraryService) {}

  async execute({ userId, ids }: ExportLibraryQuery): Promise<ReturnType<typeof libraryExport>> {
    const wanted = new Set(ids);
    const sources = (await this.library.list(userId)).filter((s) => !wanted.size || wanted.has(s.id));
    return libraryExport(sources, nowIso());
  }
}
