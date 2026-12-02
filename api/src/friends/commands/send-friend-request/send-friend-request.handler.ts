import { CommandHandler, type ICommandHandler } from '@nestjs/cqrs';
import { FriendsService } from '../../friends.service';
import type { FriendsState } from '../../friends.types';
import { SendFriendRequestCommand } from './send-friend-request.command';

@CommandHandler(SendFriendRequestCommand)
export class SendFriendRequestHandler implements ICommandHandler<SendFriendRequestCommand, FriendsState> {
  constructor(private readonly friends: FriendsService) {}

  async execute({ user, to }: SendFriendRequestCommand): Promise<FriendsState> {
    await this.friends.request(user, to);
    return this.friends.state(user);
  }
}
