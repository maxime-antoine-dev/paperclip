import { Module } from '@nestjs/common';
import { BoardModule } from '../board/board.module';
import { ProjectsModule } from '../projects/projects.module';
import { SourcesModule } from '../sources/sources.module';
import { ApplyImportHandler } from './commands/apply-import/apply-import.handler';
import { ImportBoardHandler } from './commands/import-board/import-board.handler';
import { ExchangeController } from './exchange.controller';
import { ExportLibraryHandler } from './queries/export-library/export-library.handler';
import { ExportProjectHandler } from './queries/export-project/export-project.handler';

@Module({
  imports: [ProjectsModule, BoardModule, SourcesModule],
  controllers: [ExchangeController],
  providers: [ImportBoardHandler, ApplyImportHandler, ExportProjectHandler, ExportLibraryHandler],
})
export class ExchangeModule {}
