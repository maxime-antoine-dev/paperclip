import { CommandHandler, type ICommandHandler } from '@nestjs/cqrs';
import { FriendsService } from '../../friends.service';
import type { FriendsState } from '../../friends.types';
import { AcceptFriendRequestCommand } from './accept-friend-request.command';

@CommandHandler(AcceptFriendRequestCommand)
export class AcceptFriendRequestHandler implements ICommandHandler<AcceptFriendRequestCommand, FriendsState> {
  constructor(private readonly friends: FriendsService) {}

  async execute({ user, requestId }: AcceptFriendRequestCommand): Promise<FriendsState> {
    await this.friends.accept(user, requestId);
    return this.friends.state(user);
  }
}
