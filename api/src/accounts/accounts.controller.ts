import { Controller, Get, Res } from '@nestjs/common';
import { QueryBus } from '@nestjs/cqrs';
import { ApiOkResponse, ApiOperation, ApiProperty, ApiTags } from '@nestjs/swagger';
import type { Response } from 'express';
import { CurrentUser } from '../common/session/session.decorators';
import type { SessionUser } from '../common/session/session-user';
import { ExportAccountQuery } from './queries/export-account/export-account.query';
import type { AccountExport } from './queries/export-account/export-account.handler';

class SessionUserDto {
  @ApiProperty() id!: string;
  @ApiProperty() name!: string;
  @ApiProperty() email!: string;
  @ApiProperty({ type: String, nullable: true }) image!: string | null;
  @ApiProperty() emailVerified!: boolean;
}

class MeDto {
  @ApiProperty({ type: SessionUserDto }) user!: SessionUserDto;
}

/** Your account. Signing in, out and deleting the account are Better Auth's routes (/api/auth/*). */
@ApiTags('Account')
@Controller('me')
export class AccountsController {
  constructor(private readonly queries: QueryBus) {}

  @ApiOperation({ summary: 'Who is signed in' })
  @ApiOkResponse({ type: MeDto })
  @Get()
  me(@CurrentUser() user: SessionUser): { user: SessionUser } {
    return { user };
  }

  @ApiOperation({ summary: 'Download everything your account holds, as JSON' })
  @ApiOkResponse({ description: 'The export file.', schema: { type: 'object', additionalProperties: true } })
  @Get('export')
  async export(@CurrentUser() user: SessionUser, @Res({ passthrough: true }) res: Response): Promise<AccountExport> {
    const out = await this.queries.execute<ExportAccountQuery, AccountExport>(new ExportAccountQuery(user.id));
    res.setHeader('Content-Disposition', `attachment; filename="paperclip-export-${out.exportedAt.slice(0, 10)}.json"`);
    return out;
  }
}
