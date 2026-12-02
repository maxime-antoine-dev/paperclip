import { Module } from '@nestjs/common';
import { AcceptFriendRequestHandler } from './commands/accept-friend-request/accept-friend-request.handler';
import { CancelFriendRequestHandler } from './commands/cancel-friend-request/cancel-friend-request.handler';
import { RemoveFriendHandler } from './commands/remove-friend/remove-friend.handler';
import { SendFriendRequestHandler } from './commands/send-friend-request/send-friend-request.handler';
import { FriendsController } from './friends.controller';
import { FriendsService } from './friends.service';
import { ListFriendsHandler } from './queries/list-friends/list-friends.handler';

@Module({
  controllers: [FriendsController],
  providers: [FriendsService, SendFriendRequestHandler, AcceptFriendRequestHandler, CancelFriendRequestHandler, RemoveFriendHandler, ListFriendsHandler],
  exports: [FriendsService],
})
export class FriendsModule {}
