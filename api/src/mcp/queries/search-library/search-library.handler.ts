import { type IQueryHandler, QueryHandler } from '@nestjs/cqrs';
import { AiBoardService } from '../../../ai/ai-board.service';
import { sourceTitle } from '@paperclip/core/sources';
import { sourceOf, SourceLibraryService } from '../../../sources/source-library.service';
import { markedWords } from '../../../sources/text/source-text.types';
import { SourceTextService } from '../../../sources/text/source-text.service';
import { SearchLibraryQuery } from './search-library.query';

const UNIT_WORD = { page: 'p.', part: 'part', chapter: 'chapter' } as const;

/**
 * The person's sources whose fields hold every word, and (lot 33) the passages of their
 * documents that do, with the page, for read_source to read.
 */
@QueryHandler(SearchLibraryQuery)
export class SearchLibraryHandler implements IQueryHandler<SearchLibraryQuery, string> {
  constructor(
    private readonly boards: AiBoardService,
    private readonly texts: SourceTextService,
    private readonly library: SourceLibraryService,
  ) {}

  async execute({ userId, query }: SearchLibraryQuery): Promise<string> {
    const fields = await this.boards.searchLibrary(userId, query, 25);
    const hits = typeof query === 'string' && query.trim() ? await this.texts.search(userId, query, { limit: 10 }) : [];
    if (!hits.length) return fields;
    const lines = await Promise.all(hits.map(async (h) => {
      const row = await this.library.get(h.sourceId);
      const title = row ? sourceTitle(sourceOf(row)) : h.sourceId;
      return `- ${title} (source ${h.sourceId}), ${UNIT_WORD[h.unit]} ${h.page}: ${markedWords(h.passage)}`;
    }));
    return `${fields}\n\nInside the documents (the words found between « and »; read_source reads more):\n${lines.join('\n')}`;
  }
}
