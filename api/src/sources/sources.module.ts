import { Module } from '@nestjs/common';
import { ProjectsModule } from '../projects/projects.module';
import { AddSourceHandler } from './commands/add-source/add-source.handler';
import { DeleteSourceHandler } from './commands/delete-source/delete-source.handler';
import { RemoveSourceFileHandler } from './commands/remove-source-file/remove-source-file.handler';
import { SetSourceFileHandler } from './commands/set-source-file/set-source-file.handler';
import { UpdateSourceHandler } from './commands/update-source/update-source.handler';
import { ProjectSourcesController } from './project-sources.controller';
import { GetProjectSourceDocumentHandler } from './queries/get-project-source-document/get-project-source-document.handler';
import { GetSourceDocumentHandler } from './queries/get-source-document/get-source-document.handler';
import { ListProjectSourcesHandler } from './queries/list-project-sources/list-project-sources.handler';
import { ListSourcesHandler } from './queries/list-sources/list-sources.handler';
import { SourceDocumentsService } from './source-documents.service';
import { SourceLibraryService } from './source-library.service';
import { SourcesController } from './sources.controller';

@Module({
  imports: [ProjectsModule],
  controllers: [SourcesController, ProjectSourcesController],
  providers: [
    SourceLibraryService, SourceDocumentsService,
    AddSourceHandler, UpdateSourceHandler, DeleteSourceHandler, SetSourceFileHandler, RemoveSourceFileHandler,
    ListSourcesHandler, GetSourceDocumentHandler, ListProjectSourcesHandler, GetProjectSourceDocumentHandler,
  ],
  exports: [SourceLibraryService, SourceDocumentsService],
})
export class SourcesModule {}
