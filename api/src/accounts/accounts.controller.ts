import { Body, Controller, Get, HttpCode, Post, Res } from '@nestjs/common';
import { CommandBus, QueryBus } from '@nestjs/cqrs';
import { ApiOkResponse, ApiOperation, ApiProperty, ApiTags } from '@nestjs/swagger';
import { OkDto } from '../common/dto/ok.dto';
import { StorageUseDto } from '../quota/quota.dto';
import { AcceptTermsCommand } from './commands/accept-terms/accept-terms.command';
import { PurgeDeletedProjectsCommand } from '../projects/commands/purge-deleted-projects/purge-deleted-projects.command';
import type { Purged } from '../projects/commands/purge-deleted-projects/purge-deleted-projects.handler';
import { GetMeQuery } from './queries/get-me/get-me.query';
import type { Me } from './queries/get-me/get-me.handler';
import { GetStorageQuery } from './queries/get-storage/get-storage.query';
import type { Storage } from './queries/get-storage/get-storage.handler';
import type { Response } from 'express';
import { CurrentUser } from '../common/session/session.decorators';
import { WithoutTerms } from '../common/session/without-terms.decorator';
import type { SessionUser } from '../common/session/session-user';
import { ExportAccountQuery } from './queries/export-account/export-account.query';
import type { AccountExport } from './queries/export-account/export-account.handler';

class SessionUserDto {
  @ApiProperty() id!: string;
  @ApiProperty() name!: string;
  @ApiProperty() email!: string;
  @ApiProperty({ type: String, nullable: true }) image!: string | null;
  @ApiProperty() emailVerified!: boolean;
  @ApiProperty({ description: 'Sees the admin page (ADMIN_EMAILS, lot 7).' }) admin!: boolean;
  @ApiProperty({ description: 'Accepted the server\'s current terms, or the server asks for none (lot 7).' }) termsAccepted!: boolean;
}

class StorageDto {
  @ApiProperty({ type: StorageUseDto }) use!: StorageUseDto;
  @ApiProperty({ type: Number, nullable: true, description: 'Bytes the account may store (QUOTA_MB), null for no limit.' }) quota!: number | null;
}

class PurgedDto {
  @ApiProperty({ description: 'How many deleted projects were removed for good.' }) projects!: number;
}

class AcceptTermsDto {
  @ApiProperty({ description: 'The version shown (GET /api/config: terms.version).' }) version!: string;
}

class MeDto {
  @ApiProperty({ type: SessionUserDto }) user!: SessionUserDto;
}

/** Your account. Signing in, out and deleting the account are Better Auth's routes (/api/auth/*). */
@ApiTags('Account')
@Controller('me')
export class AccountsController {
  constructor(
    private readonly commands: CommandBus,
    private readonly queries: QueryBus,
  ) {}

  @ApiOperation({ summary: 'Who is signed in' })
  @ApiOkResponse({ type: MeDto })
  @Get()
  @WithoutTerms()
  me(@CurrentUser() user: SessionUser): Promise<{ user: Me }> {
    return this.queries.execute(new GetMeQuery(user));
  }

  @ApiOperation({ summary: 'What your account stores, against its quota' })
  @ApiOkResponse({ type: StorageDto })
  @Get('storage')
  @WithoutTerms()
  storage(@CurrentUser() user: SessionUser): Promise<Storage> {
    return this.queries.execute(new GetStorageQuery(user.id));
  }

  @ApiOperation({
    summary: 'Remove your deleted projects for good now',
    description: 'They count in your storage until the purge removes them (lot 12); this frees their space at once. It cannot be undone.',
  })
  @ApiOkResponse({ type: PurgedDto })
  @Post('storage/purge')
  @HttpCode(200)
  @WithoutTerms()
  async purgeDeleted(@CurrentUser() user: SessionUser): Promise<PurgedDto> {
    const { projects } = await this.commands.execute<PurgeDeletedProjectsCommand, Purged>(new PurgeDeletedProjectsCommand(0, new Date(), user.id));
    return { projects };
  }

  @ApiOperation({ summary: 'Accept the server\'s terms of use and privacy policy' })
  @ApiOkResponse({ type: OkDto })
  @Post('terms')
  @HttpCode(200)
  @WithoutTerms()
  acceptTerms(@CurrentUser() user: SessionUser, @Body() dto: AcceptTermsDto): Promise<OkDto> {
    return this.commands.execute(new AcceptTermsCommand(user.id, dto.version));
  }

  @ApiOperation({ summary: 'Download everything your account holds, as JSON' })
  @ApiOkResponse({ description: 'The export file.', schema: { type: 'object', additionalProperties: true } })
  @Get('export')
  @WithoutTerms()
  async export(@CurrentUser() user: SessionUser, @Res({ passthrough: true }) res: Response): Promise<AccountExport> {
    const out = await this.queries.execute<ExportAccountQuery, AccountExport>(new ExportAccountQuery(user.id));
    res.setHeader('Content-Disposition', `attachment; filename="paperclip-export-${out.exportedAt.slice(0, 10)}.json"`);
    return out;
  }
}
