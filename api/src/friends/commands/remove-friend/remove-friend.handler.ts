import { CommandHandler, type ICommandHandler } from '@nestjs/cqrs';
import { FriendsService } from '../../friends.service';
import type { FriendsState } from '../../friends.types';
import { RemoveFriendCommand } from './remove-friend.command';

@CommandHandler(RemoveFriendCommand)
export class RemoveFriendHandler implements ICommandHandler<RemoveFriendCommand, FriendsState> {
  constructor(private readonly friends: FriendsService) {}

  async execute({ user, friendId }: RemoveFriendCommand): Promise<FriendsState> {
    await this.friends.remove(user, friendId);
    return this.friends.state(user);
  }
}
