import { Controller, Get } from '@nestjs/common';
import { QueryBus } from '@nestjs/cqrs';
import { ApiOkResponse, ApiOperation, ApiProperty, ApiTags } from '@nestjs/swagger';
import { WithoutTerms } from '../common/session/without-terms.decorator';
import { GetServerConfigQuery } from './queries/get-server-config/get-server-config.query';
import type { ServerConfig } from './queries/get-server-config/get-server-config.handler';

class UploadLimitsDto {
  @ApiProperty({ description: 'Largest capsule image, in bytes (MAX_UPLOAD_MB).' }) image!: number;
  @ApiProperty({ description: 'Largest source document, in bytes (MAX_DOCUMENT_MB).' }) document!: number;
}

class TermsDto {
  @ApiProperty({ description: 'Changes when the terms do: everyone accepts again (TERMS_VERSION).' }) version!: string;
  @ApiProperty({ description: 'Who runs this server (OPERATOR_NAME).' }) operator!: string;
  @ApiProperty({ description: 'How to reach them (OPERATOR_EMAIL); may be empty.' }) email!: string;
  @ApiProperty({ type: String, nullable: true, description: 'The operator\'s own terms (TERMS_URL), instead of the built-in ones.' }) termsUrl!: string | null;
  @ApiProperty({ type: String, nullable: true, description: 'The operator\'s own privacy policy (PRIVACY_URL).' }) privacyUrl!: string | null;
}

class ServerConfigDto {
  @ApiProperty() version!: string;
  @ApiProperty({ enum: ['open', 'invite-only'] }) signup!: string;
  @ApiProperty({ enum: ['smtp', 'console'], description: 'console: emails are printed in the server terminal.' }) emailDelivery!: string;
  @ApiProperty({ description: 'Password accounts must confirm their email before signing in.' }) emailVerification!: boolean;
  @ApiProperty({ enum: ['github', 'google'], isArray: true }) providers!: string[];
  @ApiProperty({ type: UploadLimitsDto }) limits!: UploadLimitsDto;
  @ApiProperty({ description: 'Pieces can be published at a public address (on unless PUBLISHING=off).' }) publishing!: boolean;
  @ApiProperty({ type: Number, nullable: true, description: 'Bytes each account may store (QUOTA_MB), null for no limit.' }) quota!: number | null;
  @ApiProperty({ type: TermsDto, nullable: true, description: 'The terms everyone accepts, null on a server that asks for none.' }) terms!: TermsDto | null;
  @ApiProperty({ description: 'The source code this server runs (SOURCE_URL).' }) sourceUrl!: string;
  @ApiProperty({ description: 'Days a deleted project is kept before it is removed for good (PURGE_AFTER_DAYS).' }) purgeAfterDays!: number;
}

/**
 * Better Auth's own routes (/api/auth/*: sign-up, sign-in, sign-out, sign-in links, OAuth,
 * delete-user) are not Nest routes and not in this file; see docs/API.md.
 */
@ApiTags('Server')
@Controller('config')
// Anyone may open it, so also someone who has not accepted the terms yet (lot 12).
@WithoutTerms()
export class AuthController {
  constructor(private readonly queries: QueryBus) {}

  @ApiOperation({ summary: 'How this server signs people in' })
  @ApiOkResponse({ type: ServerConfigDto })
  @Get()
  config(): Promise<ServerConfig> {
    return this.queries.execute(new GetServerConfigQuery());
  }
}
