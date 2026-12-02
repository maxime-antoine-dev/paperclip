import { Body, Controller, Delete, Get, HttpCode, Param, Patch, Post, Put } from '@nestjs/common';
import { CommandBus, QueryBus } from '@nestjs/cqrs';
import { ApiCreatedResponse, ApiOkResponse, ApiOperation, ApiTags } from '@nestjs/swagger';
import { Viewer } from '../common/session/session.decorators';
import type { Viewer as ViewerType } from '../common/session/session-user';
import { CreateInviteCommand } from './commands/create-invite/create-invite.command';
import { RemoveMemberCommand } from './commands/remove-member/remove-member.command';
import { ResendInviteCommand } from './commands/resend-invite/resend-invite.command';
import { RevokeInviteCommand } from './commands/revoke-invite/revoke-invite.command';
import { SetLinkCommand } from './commands/set-link/set-link.command';
import { SetMemberRoleCommand } from './commands/set-member-role/set-member-role.command';
import { TransferOwnershipCommand } from './commands/transfer-ownership/transfer-ownership.command';
import { CreateInviteDto, SetLinkDto, SetRoleDto, SharingDto, SharingWithInviteLinkDto, TransferDto } from './dto/sharing.dto';
import { GetSharingQuery } from './queries/get-sharing/get-sharing.query';
import type { Sharing } from './sharing.types';

/** The owner's side of sharing: members, invitations and the share link. */
@ApiTags('Sharing')
@Controller('projects/:id')
export class SharingController {
  constructor(
    private readonly commands: CommandBus,
    private readonly queries: QueryBus,
  ) {}

  @ApiOperation({ summary: 'Members, pending invitations and the share link (owner)' })
  @ApiOkResponse({ type: SharingDto })
  @Get('sharing')
  sharing(@Param('id') id: string, @Viewer() viewer: ViewerType): Promise<Sharing> {
    return this.queries.execute(new GetSharingQuery(id, viewer));
  }

  @ApiOperation({ summary: 'Invite someone by email (owner). Replaces a pending invitation to the same address' })
  @ApiCreatedResponse({ type: SharingWithInviteLinkDto })
  @Post('invites')
  invite(@Param('id') id: string, @Viewer() viewer: ViewerType, @Body() dto: CreateInviteDto): Promise<Sharing & { inviteLink: string | null }> {
    return this.commands.execute(new CreateInviteCommand(id, viewer, dto.email, dto.role));
  }

  @ApiOperation({ summary: 'Send a pending invitation again (owner)' })
  @ApiOkResponse({ type: SharingWithInviteLinkDto })
  @Post('invites/:inviteId/resend')
  @HttpCode(200)
  resend(@Param('id') id: string, @Param('inviteId') inviteId: string, @Viewer() viewer: ViewerType): Promise<Sharing & { inviteLink: string | null }> {
    return this.commands.execute(new ResendInviteCommand(id, viewer, inviteId));
  }

  @ApiOperation({ summary: 'Cancel a pending invitation (owner)' })
  @ApiOkResponse({ type: SharingDto })
  @Delete('invites/:inviteId')
  revoke(@Param('id') id: string, @Param('inviteId') inviteId: string, @Viewer() viewer: ViewerType): Promise<Sharing> {
    return this.commands.execute(new RevokeInviteCommand(id, viewer, inviteId));
  }

  @ApiOperation({ summary: "Change a member's role (owner)" })
  @ApiOkResponse({ type: SharingDto })
  @Patch('members/:userId')
  setRole(@Param('id') id: string, @Param('userId') userId: string, @Viewer() viewer: ViewerType, @Body() dto: SetRoleDto): Promise<Sharing> {
    return this.commands.execute(new SetMemberRoleCommand(id, viewer, userId, dto.role));
  }

  @ApiOperation({ summary: 'Make another member the owner; you become an editor (owner)' })
  @ApiOkResponse({ type: SharingDto })
  @Post('transfer')
  @HttpCode(200)
  transfer(@Param('id') id: string, @Viewer() viewer: ViewerType, @Body() dto: TransferDto): Promise<Sharing> {
    return this.commands.execute(new TransferOwnershipCommand(id, viewer, dto.userId));
  }

  @ApiOperation({ summary: 'Remove a member (owner)' })
  @ApiOkResponse({ type: SharingDto })
  @Delete('members/:userId')
  remove(@Param('id') id: string, @Param('userId') userId: string, @Viewer() viewer: ViewerType): Promise<Sharing> {
    return this.commands.execute(new RemoveMemberCommand(id, viewer, userId));
  }

  @ApiOperation({ summary: 'Turn the share link on, change what it allows, or turn it off with null (owner)' })
  @ApiOkResponse({ type: SharingDto })
  @Put('link')
  link(@Param('id') id: string, @Viewer() viewer: ViewerType, @Body() dto: SetLinkDto): Promise<Sharing> {
    return this.commands.execute(new SetLinkCommand(id, viewer, dto.role));
  }
}
