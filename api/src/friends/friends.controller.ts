import { Body, Controller, Delete, Get, HttpCode, Param, Post } from '@nestjs/common';
import { CommandBus, QueryBus } from '@nestjs/cqrs';
import { ApiOkResponse, ApiOperation, ApiTags } from '@nestjs/swagger';
import { CurrentUser } from '../common/session/session.decorators';
import type { SessionUser } from '../common/session/session-user';
import { AcceptFriendRequestCommand } from './commands/accept-friend-request/accept-friend-request.command';
import { CancelFriendRequestCommand } from './commands/cancel-friend-request/cancel-friend-request.command';
import { RemoveFriendCommand } from './commands/remove-friend/remove-friend.command';
import { SendFriendRequestCommand } from './commands/send-friend-request/send-friend-request.command';
import { FriendRequestDto, FriendsDto } from './dto/friends.dto';
import type { FriendsState } from './friends.types';
import { ListFriendsQuery } from './queries/list-friends/list-friends.query';

/** Friends (lot 5). Every route answers the whole state, so the page replaces what it shows. */
@ApiTags('Friends')
@Controller('friends')
export class FriendsController {
  constructor(
    private readonly commands: CommandBus,
    private readonly queries: QueryBus,
  ) {}

  @ApiOperation({ summary: 'Your friends, the requests waiting on either side, and people you could ask' })
  @ApiOkResponse({ type: FriendsDto })
  @Get()
  list(@CurrentUser() user: SessionUser): Promise<FriendsState> {
    return this.queries.execute(new ListFriendsQuery(user));
  }

  @ApiOperation({ summary: 'Ask someone to be your friend, by address or from your projects. If they asked you first, you are friends' })
  @ApiOkResponse({ type: FriendsDto })
  @Post('requests')
  @HttpCode(200)
  request(@CurrentUser() user: SessionUser, @Body() dto: FriendRequestDto): Promise<FriendsState> {
    return this.commands.execute(new SendFriendRequestCommand(user, { email: dto.email, userId: dto.userId }));
  }

  @ApiOperation({ summary: 'Accept a friend request sent to you' })
  @ApiOkResponse({ type: FriendsDto })
  @Post('requests/:rid/accept')
  @HttpCode(200)
  accept(@CurrentUser() user: SessionUser, @Param('rid') rid: string): Promise<FriendsState> {
    return this.commands.execute(new AcceptFriendRequestCommand(user, rid));
  }

  @ApiOperation({ summary: 'Cancel a request you sent, or decline one sent to you' })
  @ApiOkResponse({ type: FriendsDto })
  @Delete('requests/:rid')
  cancel(@CurrentUser() user: SessionUser, @Param('rid') rid: string): Promise<FriendsState> {
    return this.commands.execute(new CancelFriendRequestCommand(user, rid));
  }

  @ApiOperation({ summary: 'End a friendship, for both of you' })
  @ApiOkResponse({ type: FriendsDto })
  @Delete(':userId')
  remove(@CurrentUser() user: SessionUser, @Param('userId') userId: string): Promise<FriendsState> {
    return this.commands.execute(new RemoveFriendCommand(user, userId));
  }
}
