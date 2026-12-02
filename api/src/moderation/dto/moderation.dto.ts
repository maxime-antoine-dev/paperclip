import { ApiProperty, ApiPropertyOptional } from '@nestjs/swagger';
import { REPORT_REASONS } from '@paperclip/core/moderation';
import { StorageUseDto } from '../../quota/quota.dto';

const REASONS = REPORT_REASONS.map((r) => r.id);

export class ReportPageDto {
  @ApiProperty({ description: 'The page: its address (<APP_URL>/a/<id>-<slug>) or its id.' }) page!: string;
  @ApiProperty({ enum: REASONS }) reason!: string;
  @ApiPropertyOptional({ description: 'What is wrong, at most 2,000 characters. Needed with "other".' }) details?: string;
  @ApiPropertyOptional({ description: 'Where the operator can answer. A signed-in reader\'s own address by default.' }) email?: string;
}

class DiskDto {
  @ApiProperty() free!: number;
  @ApiProperty() size!: number;
}

class AdminLimitsDto {
  @ApiProperty({ type: Number, nullable: true, description: 'Bytes per account (QUOTA_MB), null for none.' }) quota!: number | null;
  @ApiProperty({ type: Number, nullable: true, description: 'MAX_USERS, null for none.' }) maxUsers!: number | null;
  @ApiProperty({ enum: ['open', 'invite-only'] }) signup!: string;
  @ApiProperty() publishing!: boolean;
}

export class AdminOverviewDto {
  @ApiProperty() accounts!: number;
  @ApiProperty() suspended!: number;
  @ApiProperty() projects!: number;
  @ApiProperty({ description: 'Deleted, waiting for `npm run purge`.' }) deletedProjects!: number;
  @ApiProperty() openReports!: number;
  @ApiProperty({ type: StorageUseDto, description: 'Everything stored, deleted projects included.' }) storage!: StorageUseDto;
  @ApiProperty({ type: DiskDto, nullable: true, description: 'The disk that holds DATA_DIR.' }) disk!: DiskDto | null;
  @ApiProperty({ type: AdminLimitsDto }) limits!: AdminLimitsDto;
}

class SuspensionDto {
  @ApiProperty() reason!: string;
  @ApiProperty() at!: string;
}

class AdminAccountDto {
  @ApiProperty() id!: string;
  @ApiProperty() name!: string;
  @ApiProperty() email!: string;
  @ApiProperty() emailVerified!: boolean;
  @ApiProperty() createdAt!: string;
  @ApiProperty({ type: String, nullable: true }) lastSeenAt!: string | null;
  @ApiProperty({ description: 'Projects it owns, not deleted.' }) projects!: number;
  @ApiProperty({ type: StorageUseDto }) storage!: StorageUseDto;
  @ApiProperty({ type: SuspensionDto, nullable: true }) suspension!: SuspensionDto | null;
}

export class AdminAccountListDto {
  @ApiProperty({ type: [AdminAccountDto], description: 'Newest first, 200 at most.' }) accounts!: AdminAccountDto[];
  @ApiProperty({ description: 'There are more: search to narrow.' }) more!: boolean;
}

class ReportOwnerDto {
  @ApiProperty() id!: string;
  @ApiProperty() name!: string;
  @ApiProperty() email!: string;
  @ApiProperty() suspended!: boolean;
}

class ReportedPageDto {
  @ApiProperty() id!: string;
  @ApiProperty() title!: string;
  @ApiProperty() url!: string;
  @ApiProperty({ enum: ['link', 'public', 'friends'] }) audience!: string;
  @ApiProperty({ enum: ['up', 'unpublished', 'removed'] }) state!: string;
  @ApiProperty({ type: ReportOwnerDto, description: 'The owner of its project.' }) owner!: ReportOwnerDto;
}

class AdminReportDto {
  @ApiProperty() id!: string;
  @ApiProperty({ enum: REASONS }) reason!: string;
  @ApiProperty() details!: string;
  @ApiProperty({ type: String, nullable: true }) email!: string | null;
  @ApiProperty() createdAt!: string;
  @ApiProperty({ type: String, nullable: true }) resolvedAt!: string | null;
  @ApiProperty({ type: String, enum: ['removed', 'dismissed'], nullable: true }) resolution!: string | null;
  @ApiProperty({ type: ReportedPageDto }) page!: ReportedPageDto;
}

export class AdminReportListDto {
  @ApiProperty({ type: [AdminReportDto], description: 'Open ones first, newest first, 200 at most.' }) reports!: AdminReportDto[];
}

export class SuspendAccountDto {
  @ApiPropertyOptional({ description: 'A note for the operator, at most 500 characters.' }) reason?: string;
}

export class SuspendedDto {
  @ApiProperty({ description: 'Published pages removed with the suspension.' }) pagesRemoved!: number;
}
