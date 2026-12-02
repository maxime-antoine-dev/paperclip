import { ApiProperty, ApiPropertyOptional } from '@nestjs/swagger';

const SHARED = ['editor', 'viewer'];

export class MemberDto {
  @ApiProperty() userId!: string;
  @ApiProperty({ enum: ['owner', 'editor', 'viewer'] }) role!: string;
  @ApiProperty({ description: 'Joined through the share link: turning the link off removes them.' }) viaLink!: boolean;
  @ApiProperty() name!: string;
  @ApiProperty() email!: string;
  @ApiProperty({ type: String, nullable: true }) image!: string | null;
  @ApiProperty() since!: string;
}

export class InviteDto {
  @ApiProperty() id!: string;
  @ApiProperty() email!: string;
  @ApiProperty({ enum: SHARED }) role!: string;
  @ApiProperty() createdAt!: string;
  @ApiProperty() expiresAt!: string;
}

export class LinkDto {
  @ApiProperty({ enum: SHARED }) role!: string;
  @ApiProperty() token!: string;
  @ApiProperty() createdAt!: string;
}

export class SharingDto {
  @ApiProperty({ type: [MemberDto] }) members!: MemberDto[];
  @ApiProperty({ type: [InviteDto], description: 'Pending invitations only.' }) invites!: InviteDto[];
  @ApiProperty({ type: LinkDto, nullable: true }) link!: LinkDto | null;
}

export class SharingWithInviteLinkDto extends SharingDto {
  @ApiProperty({ type: String, nullable: true, description: 'The invitation link, only when the server has no email delivery.' })
  inviteLink!: string | null;
}

export class CreateInviteDto {
  @ApiProperty() email!: string;
  @ApiPropertyOptional({ enum: SHARED, default: 'editor' }) role?: string;
}

export class SetRoleDto {
  @ApiProperty({ enum: SHARED }) role!: string;
}

export class TransferDto {
  @ApiProperty({ description: 'A member of the project: they become the owner, and you an editor.' }) userId!: string;
}

export class SetLinkDto {
  @ApiProperty({ enum: SHARED, nullable: true, description: 'null turns the link off.' }) role!: string | null;
}

export class ProjectRefDto {
  @ApiProperty() id!: string;
  @ApiProperty() title!: string;
}

export class InviteInfoDto {
  @ApiProperty() email!: string;
  @ApiProperty({ enum: SHARED }) role!: string;
  @ApiProperty({ enum: ['pending', 'accepted', 'revoked', 'expired'] }) status!: string;
  @ApiProperty({ type: ProjectRefDto }) project!: ProjectRefDto;
  @ApiProperty({ type: String, nullable: true }) invitedBy!: string | null;
}

export class AcceptedDto {
  @ApiProperty() projectId!: string;
}

export class JoinedDto {
  @ApiProperty() projectId!: string;
  @ApiProperty({ enum: ['owner', 'editor', 'viewer'] }) role!: string;
}

export class ShareLinkProjectDto {
  @ApiProperty() id!: string;
  @ApiProperty() title!: string;
  @ApiProperty({ type: String, nullable: true }) owner!: string | null;
}

export class ShareLinkInfoDto {
  @ApiProperty({ type: ShareLinkProjectDto }) project!: ShareLinkProjectDto;
  @ApiProperty({ enum: SHARED }) role!: string;
  @ApiProperty({ type: String, nullable: true, enum: ['owner', 'editor', 'viewer'], description: 'The role of the signed-in person, if already a member.' })
  memberRole!: string | null;
}
