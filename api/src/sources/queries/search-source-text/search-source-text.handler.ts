import { type IQueryHandler, QueryHandler } from '@nestjs/cqrs';
import { SourceTextService, type TextHit } from '../../text/source-text.service';
import { SearchSourceTextQuery } from './search-source-text.query';

/** Sources answered at most. */
const HITS = 30;

@QueryHandler(SearchSourceTextQuery)
export class SearchSourceTextHandler implements IQueryHandler<SearchSourceTextQuery, { hits: TextHit[] }> {
  constructor(private readonly texts: SourceTextService) {}

  async execute({ user, q }: SearchSourceTextQuery): Promise<{ hits: TextHit[] }> {
    const query = typeof q === 'string' ? q.slice(0, 200) : '';
    return { hits: await this.texts.search(user.id, query, { limit: HITS }) };
  }
}
