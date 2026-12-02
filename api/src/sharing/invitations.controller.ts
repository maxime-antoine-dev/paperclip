import { Controller, Get, HttpCode, Param, Post } from '@nestjs/common';
import { CommandBus, QueryBus } from '@nestjs/cqrs';
import { ApiOkResponse, ApiOperation, ApiTags } from '@nestjs/swagger';
import type { Role } from '@paperclip/core/model';
import { CurrentUser, Viewer } from '../common/session/session.decorators';
import type { SessionUser, Viewer as ViewerType } from '../common/session/session-user';
import { AcceptInviteCommand } from './commands/accept-invite/accept-invite.command';
import { JoinViaLinkCommand } from './commands/join-via-link/join-via-link.command';
import { AcceptedDto, InviteInfoDto, JoinedDto, ShareLinkInfoDto } from './dto/sharing.dto';
import { GetInviteQuery } from './queries/get-invite/get-invite.query';
import type { InviteInfo } from './queries/get-invite/get-invite.handler';
import { GetShareLinkQuery } from './queries/get-share-link/get-share-link.query';
import type { ShareLinkInfo } from './queries/get-share-link/get-share-link.handler';

/** The recipient's side: an invitation link and a share link. */
@ApiTags('Sharing')
@Controller()
export class InvitationsController {
  constructor(
    private readonly commands: CommandBus,
    private readonly queries: QueryBus,
  ) {}

  @ApiOperation({ summary: 'What an invitation is for, before signing in' })
  @ApiOkResponse({ type: InviteInfoDto })
  @Get('invites/:token')
  invite(@Param('token') token: string): Promise<InviteInfo> {
    return this.queries.execute(new GetInviteQuery(token));
  }

  @ApiOperation({ summary: 'Accept an invitation, signed in as the invited address' })
  @ApiOkResponse({ type: AcceptedDto })
  @Post('invites/:token/accept')
  @HttpCode(200)
  accept(@Param('token') token: string, @CurrentUser() user: SessionUser): Promise<{ projectId: string }> {
    return this.commands.execute(new AcceptInviteCommand(token, user));
  }

  @ApiOperation({ summary: 'What a share link opens' })
  @ApiOkResponse({ type: ShareLinkInfoDto })
  @Get('share/:token')
  shareLink(@Param('token') token: string, @Viewer() viewer: ViewerType): Promise<ShareLinkInfo> {
    return this.queries.execute(new GetShareLinkQuery(token, viewer.user));
  }

  @ApiOperation({ summary: 'Join a project through its share link' })
  @ApiOkResponse({ type: JoinedDto })
  @Post('share/:token/join')
  @HttpCode(200)
  join(@Param('token') token: string, @CurrentUser() user: SessionUser): Promise<{ projectId: string; role: Role }> {
    return this.commands.execute(new JoinViaLinkCommand(token, user));
  }
}
