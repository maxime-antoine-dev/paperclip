import { Body, Controller, Get, HttpCode, Param, Post, Query, UseGuards } from '@nestjs/common';
import { CommandBus, QueryBus } from '@nestjs/cqrs';
import { ApiOkResponse, ApiOperation, ApiQuery, ApiTags } from '@nestjs/swagger';
import { OkDto } from '../common/dto/ok.dto';
import { CurrentUser } from '../common/session/session.decorators';
import type { SessionUser } from '../common/session/session-user';
import { AdminGuard } from './admin.guard';
import { DismissReportCommand } from './commands/dismiss-report/dismiss-report.command';
import { LiftSuspensionCommand } from './commands/lift-suspension/lift-suspension.command';
import { RemovePageCommand } from './commands/remove-page/remove-page.command';
import { RestorePageCommand } from './commands/restore-page/restore-page.command';
import { SuspendAccountCommand } from './commands/suspend-account/suspend-account.command';
import type { Suspended } from './commands/suspend-account/suspend-account.handler';
import { AdminAccountListDto, AdminOverviewDto, AdminReportListDto, SuspendAccountDto, SuspendedDto } from './dto/moderation.dto';
import { GetAdminOverviewQuery } from './queries/get-admin-overview/get-admin-overview.query';
import type { AdminOverview } from './queries/get-admin-overview/get-admin-overview.handler';
import { ListAccountsQuery } from './queries/list-accounts/list-accounts.query';
import type { AdminAccount } from './queries/list-accounts/list-accounts.handler';
import { ListReportsQuery } from './queries/list-reports/list-reports.query';
import type { AdminReport } from './queries/list-reports/list-reports.handler';

/** The operator's page (lot 7): accounts, reports and the server. ADMIN_EMAILS only. */
@ApiTags('Admin')
@Controller('admin')
@UseGuards(AdminGuard)
export class AdminController {
  constructor(
    private readonly commands: CommandBus,
    private readonly queries: QueryBus,
  ) {}

  @ApiOperation({ summary: 'The server at a glance: accounts, storage, disk, open reports' })
  @ApiOkResponse({ type: AdminOverviewDto })
  @Get('overview')
  overview(): Promise<AdminOverview> {
    return this.queries.execute(new GetAdminOverviewQuery());
  }

  @ApiOperation({ summary: 'The accounts, newest first, with their storage' })
  @ApiQuery({ name: 'q', required: false, description: 'Part of an address or a name.' })
  @ApiOkResponse({ type: AdminAccountListDto })
  @Get('accounts')
  accounts(@Query('q') q: unknown): Promise<{ accounts: AdminAccount[]; more: boolean }> {
    return this.queries.execute(new ListAccountsQuery(q));
  }

  @ApiOperation({ summary: 'Suspend an account: it is signed out, cannot sign in, and its pages are removed' })
  @ApiOkResponse({ type: SuspendedDto })
  @Post('accounts/:id/suspend')
  @HttpCode(200)
  suspend(@Param('id') id: string, @CurrentUser() admin: SessionUser, @Body() dto: SuspendAccountDto): Promise<Suspended> {
    return this.commands.execute(new SuspendAccountCommand(id, dto.reason, admin.id));
  }

  @ApiOperation({ summary: 'Let a suspended account sign in again (its removed pages stay removed)' })
  @ApiOkResponse({ type: OkDto })
  @Post('accounts/:id/unsuspend')
  @HttpCode(200)
  unsuspend(@Param('id') id: string): Promise<OkDto> {
    return this.commands.execute(new LiftSuspensionCommand(id));
  }

  @ApiOperation({ summary: 'Reports of published pages, open ones first' })
  @ApiQuery({ name: 'all', required: false, description: '"true" lists the closed ones too.' })
  @ApiOkResponse({ type: AdminReportListDto })
  @Get('reports')
  reports(@Query('all') all: unknown): Promise<{ reports: AdminReport[] }> {
    return this.queries.execute(new ListReportsQuery(all === 'true'));
  }

  @ApiOperation({ summary: 'Close a report and leave the page up' })
  @ApiOkResponse({ type: OkDto })
  @Post('reports/:id/dismiss')
  @HttpCode(200)
  dismiss(@Param('id') id: string, @CurrentUser() admin: SessionUser): Promise<OkDto> {
    return this.commands.execute(new DismissReportCommand(id, admin.id));
  }

  @ApiOperation({ summary: 'Remove a published page: it answers 410, and its open reports close' })
  @ApiOkResponse({ type: OkDto })
  @Post('pages/:id/remove')
  @HttpCode(200)
  remove(@Param('id') id: string, @CurrentUser() admin: SessionUser): Promise<OkDto> {
    return this.commands.execute(new RemovePageCommand(id, admin.id));
  }

  @ApiOperation({ summary: 'Put a removed page back, as it was' })
  @ApiOkResponse({ type: OkDto })
  @Post('pages/:id/restore')
  @HttpCode(200)
  restore(@Param('id') id: string): Promise<OkDto> {
    return this.commands.execute(new RestorePageCommand(id));
  }
}
