import { Module } from '@nestjs/common';
import { ProjectsModule } from '../projects/projects.module';
import { SourcesModule } from '../sources/sources.module';
import { AccountsController } from './accounts.controller';
import { RemoveAccountFilesHandler } from './commands/remove-account-files/remove-account-files.handler';
import { ExportAccountHandler } from './queries/export-account/export-account.handler';

@Module({
  imports: [ProjectsModule, SourcesModule],
  controllers: [AccountsController],
  providers: [RemoveAccountFilesHandler, ExportAccountHandler],
})
export class AccountsModule {}
