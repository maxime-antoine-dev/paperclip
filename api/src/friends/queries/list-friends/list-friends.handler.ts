import { type IQueryHandler, QueryHandler } from '@nestjs/cqrs';
import { FriendsService } from '../../friends.service';
import type { FriendsState } from '../../friends.types';
import { ListFriendsQuery } from './list-friends.query';

@QueryHandler(ListFriendsQuery)
export class ListFriendsHandler implements IQueryHandler<ListFriendsQuery, FriendsState> {
  constructor(private readonly friends: FriendsService) {}

  execute({ user }: ListFriendsQuery): Promise<FriendsState> {
    return this.friends.state(user);
  }
}
