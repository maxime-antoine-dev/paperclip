import { type IQueryHandler, QueryHandler } from '@nestjs/cqrs';
import type { LibrarySource } from '@paperclip/core/sources';
import { SourceLibraryService } from '../../source-library.service';
import { ListSourcesQuery } from './list-sources.query';

@QueryHandler(ListSourcesQuery)
export class ListSourcesHandler implements IQueryHandler<ListSourcesQuery, { sources: LibrarySource[] }> {
  constructor(private readonly library: SourceLibraryService) {}

  async execute({ userId }: ListSourcesQuery): Promise<{ sources: LibrarySource[] }> {
    return { sources: await this.library.list(userId) };
  }
}
