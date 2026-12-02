import { type IQueryHandler, QueryHandler } from '@nestjs/cqrs';
import type { FriendSource } from '@paperclip/core/sources';
import { SourceLibraryService } from '../../source-library.service';
import { ListFriendSourcesQuery } from './list-friend-sources.query';

@QueryHandler(ListFriendSourcesQuery)
export class ListFriendSourcesHandler implements IQueryHandler<ListFriendSourcesQuery, { sources: FriendSource[] }> {
  constructor(private readonly library: SourceLibraryService) {}

  async execute({ userId }: ListFriendSourcesQuery): Promise<{ sources: FriendSource[] }> {
    return { sources: await this.library.friendSources(userId) };
  }
}
