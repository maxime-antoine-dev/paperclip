import { Controller, Get } from '@nestjs/common';
import { QueryBus } from '@nestjs/cqrs';
import { ApiOkResponse, ApiOperation, ApiTags } from '@nestjs/swagger';
import { CurrentUser } from '../common/session/session.decorators';
import type { SessionUser } from '../common/session/session-user';
import { FriendArticlesDto } from './dto/publication.dto';
import type { FriendArticle } from './queries/list-friend-articles/list-friend-articles.handler';
import { ListFriendArticlesQuery } from './queries/list-friend-articles/list-friend-articles.query';

/** Pieces your friends shared (lot 5). */
@ApiTags('Publishing')
@Controller('publications')
export class FriendArticlesController {
  constructor(private readonly queries: QueryBus) {}

  @ApiOperation({ summary: 'What your friends shared with friends, or published publicly, newest first' })
  @ApiOkResponse({ type: FriendArticlesDto })
  @Get('friends')
  friends(@CurrentUser() user: SessionUser): Promise<{ articles: FriendArticle[] }> {
    return this.queries.execute(new ListFriendArticlesQuery(user));
  }
}
