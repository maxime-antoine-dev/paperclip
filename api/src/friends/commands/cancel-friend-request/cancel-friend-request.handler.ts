import { CommandHandler, type ICommandHandler } from '@nestjs/cqrs';
import { FriendsService } from '../../friends.service';
import type { FriendsState } from '../../friends.types';
import { CancelFriendRequestCommand } from './cancel-friend-request.command';

@CommandHandler(CancelFriendRequestCommand)
export class CancelFriendRequestHandler implements ICommandHandler<CancelFriendRequestCommand, FriendsState> {
  constructor(private readonly friends: FriendsService) {}

  async execute({ user, requestId }: CancelFriendRequestCommand): Promise<FriendsState> {
    await this.friends.cancel(user, requestId);
    return this.friends.state(user);
  }
}
