import { Controller, Get, Query } from '@nestjs/common';
import { QueryBus } from '@nestjs/cqrs';
import { ApiOkResponse, ApiOperation, ApiQuery, ApiTags } from '@nestjs/swagger';
import { CurrentUser } from '../common/session/session.decorators';
import type { SessionUser } from '../common/session/session-user';
import { SearchResultDto } from './dto/search.dto';
import { SearchCapsulesQuery } from './queries/search-capsules/search-capsules.query';
import type { SearchResult } from './search.types';

/** The search across projects (lot 6). */
@ApiTags('Search')
@Controller('search')
export class SearchController {
  constructor(private readonly queries: QueryBus) {}

  @ApiOperation({ summary: 'Capsules matching every word, and every #tag, in all your projects' })
  @ApiQuery({ name: 'q', required: true, description: 'Words and #tags, as in a board’s search box.' })
  @ApiOkResponse({ type: SearchResultDto })
  @Get()
  search(@CurrentUser() user: SessionUser, @Query('q') q: string): Promise<SearchResult> {
    return this.queries.execute(new SearchCapsulesQuery(user.id, q));
  }
}
