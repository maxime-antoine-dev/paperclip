import { Module } from '@nestjs/common';
import { PublishingModule } from '../publishing/publishing.module';
import { AdminController } from './admin.controller';
import { AdminGuard } from './admin.guard';
import { DismissReportHandler } from './commands/dismiss-report/dismiss-report.handler';
import { LiftSuspensionHandler } from './commands/lift-suspension/lift-suspension.handler';
import { RemovePageHandler } from './commands/remove-page/remove-page.handler';
import { ReportPageHandler } from './commands/report-page/report-page.handler';
import { RestorePageHandler } from './commands/restore-page/restore-page.handler';
import { SuspendAccountHandler } from './commands/suspend-account/suspend-account.handler';
import { ModerationService } from './moderation.service';
import { GetAdminOverviewHandler } from './queries/get-admin-overview/get-admin-overview.handler';
import { ListAccountsHandler } from './queries/list-accounts/list-accounts.handler';
import { ListReportsHandler } from './queries/list-reports/list-reports.handler';
import { ReportsController } from './reports.controller';

/** Reports of published pages, their removal, suspended accounts, and the admin page (lot 7). */
@Module({
  imports: [PublishingModule],
  controllers: [ReportsController, AdminController],
  providers: [
    ModerationService, AdminGuard,
    ReportPageHandler, DismissReportHandler, RemovePageHandler, RestorePageHandler, SuspendAccountHandler, LiftSuspensionHandler,
    GetAdminOverviewHandler, ListAccountsHandler, ListReportsHandler,
  ],
})
export class ModerationModule {}
