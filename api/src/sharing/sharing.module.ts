import { Module } from '@nestjs/common';
import { ProjectsModule } from '../projects/projects.module';
import { AcceptInviteHandler } from './commands/accept-invite/accept-invite.handler';
import { CreateInviteHandler } from './commands/create-invite/create-invite.handler';
import { JoinViaLinkHandler } from './commands/join-via-link/join-via-link.handler';
import { RemoveMemberHandler } from './commands/remove-member/remove-member.handler';
import { ResendInviteHandler } from './commands/resend-invite/resend-invite.handler';
import { RevokeInviteHandler } from './commands/revoke-invite/revoke-invite.handler';
import { SetLinkHandler } from './commands/set-link/set-link.handler';
import { SetMemberRoleHandler } from './commands/set-member-role/set-member-role.handler';
import { TransferOwnershipHandler } from './commands/transfer-ownership/transfer-ownership.handler';
import { InvitationsController } from './invitations.controller';
import { InviteRateLimiter } from './invite-rate-limiter';
import { GetInviteHandler } from './queries/get-invite/get-invite.handler';
import { GetShareLinkHandler } from './queries/get-share-link/get-share-link.handler';
import { GetSharingHandler } from './queries/get-sharing/get-sharing.handler';
import { HasPendingInviteHandler } from './queries/has-pending-invite/has-pending-invite.handler';
import { SharingController } from './sharing.controller';
import { SharingService } from './sharing.service';

@Module({
  imports: [ProjectsModule],
  controllers: [SharingController, InvitationsController],
  providers: [
    SharingService, InviteRateLimiter,
    CreateInviteHandler, ResendInviteHandler, RevokeInviteHandler, SetMemberRoleHandler, RemoveMemberHandler, SetLinkHandler,
    TransferOwnershipHandler, AcceptInviteHandler, JoinViaLinkHandler,
    GetSharingHandler, GetInviteHandler, GetShareLinkHandler, HasPendingInviteHandler,
  ],
})
export class SharingModule {}
