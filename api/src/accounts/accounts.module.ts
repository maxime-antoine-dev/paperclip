import { Module } from '@nestjs/common';
import { ProjectsModule } from '../projects/projects.module';
import { SourcesModule } from '../sources/sources.module';
import { AccountsController } from './accounts.controller';
import { AcceptTermsHandler } from './commands/accept-terms/accept-terms.handler';
import { GetMeHandler } from './queries/get-me/get-me.handler';
import { GetStorageHandler } from './queries/get-storage/get-storage.handler';
import { RemoveAccountFilesHandler } from './commands/remove-account-files/remove-account-files.handler';
import { ExportAccountHandler } from './queries/export-account/export-account.handler';

@Module({
  imports: [ProjectsModule, SourcesModule],
  controllers: [AccountsController],
  providers: [RemoveAccountFilesHandler, ExportAccountHandler, GetMeHandler, GetStorageHandler, AcceptTermsHandler],
})
export class AccountsModule {}
