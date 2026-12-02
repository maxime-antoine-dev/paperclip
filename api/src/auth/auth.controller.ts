import { Controller, Get } from '@nestjs/common';
import { QueryBus } from '@nestjs/cqrs';
import { ApiOkResponse, ApiOperation, ApiProperty, ApiTags } from '@nestjs/swagger';
import { GetServerConfigQuery } from './queries/get-server-config/get-server-config.query';
import type { ServerConfig } from './queries/get-server-config/get-server-config.handler';

class UploadLimitsDto {
  @ApiProperty({ description: 'Largest capsule image, in bytes (MAX_UPLOAD_MB).' }) image!: number;
  @ApiProperty({ description: 'Largest source document, in bytes (MAX_DOCUMENT_MB).' }) document!: number;
}

class ServerConfigDto {
  @ApiProperty() version!: string;
  @ApiProperty({ enum: ['open', 'invite-only'] }) signup!: string;
  @ApiProperty({ enum: ['smtp', 'console'], description: 'console: emails are printed in the server terminal.' }) emailDelivery!: string;
  @ApiProperty({ description: 'Password accounts must confirm their email before signing in.' }) emailVerification!: boolean;
  @ApiProperty({ enum: ['github', 'google'], isArray: true }) providers!: string[];
  @ApiProperty({ type: UploadLimitsDto }) limits!: UploadLimitsDto;
  @ApiProperty({ description: 'Pieces can be published at a public address (PUBLISHING=on).' }) publishing!: boolean;
}

/**
 * Better Auth's own routes (/api/auth/*: sign-up, sign-in, sign-out, sign-in links, OAuth,
 * delete-user) are not Nest routes and not in this file; see docs/API.md.
 */
@ApiTags('Server')
@Controller('config')
export class AuthController {
  constructor(private readonly queries: QueryBus) {}

  @ApiOperation({ summary: 'How this server signs people in' })
  @ApiOkResponse({ type: ServerConfigDto })
  @Get()
  config(): Promise<ServerConfig> {
    return this.queries.execute(new GetServerConfigQuery());
  }
}
