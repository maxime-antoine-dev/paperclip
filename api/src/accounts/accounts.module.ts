import { Module } from '@nestjs/common';
import { APP_GUARD } from '@nestjs/core';
import { ProjectsModule } from '../projects/projects.module';
import { SourcesModule } from '../sources/sources.module';
import { AccountsController } from './accounts.controller';
import { AcceptTermsHandler } from './commands/accept-terms/accept-terms.handler';
import { GetMeHandler } from './queries/get-me/get-me.handler';
import { GetStorageHandler } from './queries/get-storage/get-storage.handler';
import { RemoveAccountFilesHandler } from './commands/remove-account-files/remove-account-files.handler';
import { ExportAccountHandler } from './queries/export-account/export-account.handler';
import { HasAcceptedTermsHandler } from './queries/has-accepted-terms/has-accepted-terms.handler';
import { TermsGuard } from './terms.guard';
import { TermsService } from './terms.service';

@Module({
  imports: [ProjectsModule, SourcesModule],
  controllers: [AccountsController],
  providers: [
    RemoveAccountFilesHandler, ExportAccountHandler, GetMeHandler, GetStorageHandler, AcceptTermsHandler, HasAcceptedTermsHandler,
    TermsService,
    // Lot 12: the terms, on every route of every module.
    { provide: APP_GUARD, useClass: TermsGuard },
  ],
})
export class AccountsModule {}
