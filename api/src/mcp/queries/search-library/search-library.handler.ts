import { type IQueryHandler, QueryHandler } from '@nestjs/cqrs';
import { AiBoardService } from '../../../ai/ai-board.service';
import { SearchLibraryQuery } from './search-library.query';

@QueryHandler(SearchLibraryQuery)
export class SearchLibraryHandler implements IQueryHandler<SearchLibraryQuery, string> {
  constructor(private readonly boards: AiBoardService) {}

  execute({ userId, query }: SearchLibraryQuery): Promise<string> {
    return this.boards.searchLibrary(userId, query, 25);
  }
}
