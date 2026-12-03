import { Module } from '@nestjs/common';
import { FriendsModule } from '../friends/friends.module';
import { ProjectsModule } from '../projects/projects.module';
import { AddSourceHandler } from './commands/add-source/add-source.handler';
import { CopyFriendSourceHandler } from './commands/copy-friend-source/copy-friend-source.handler';
import { DeleteSourceHandler } from './commands/delete-source/delete-source.handler';
import { RemoveSourceFileHandler } from './commands/remove-source-file/remove-source-file.handler';
import { SetSourceFileHandler } from './commands/set-source-file/set-source-file.handler';
import { UpdateSourceHandler } from './commands/update-source/update-source.handler';
import { ProjectSourcesController } from './project-sources.controller';
import { GetProjectSourceDocumentHandler } from './queries/get-project-source-document/get-project-source-document.handler';
import { GetSourceDocumentHandler } from './queries/get-source-document/get-source-document.handler';
import { ListProjectSourcesHandler } from './queries/list-project-sources/list-project-sources.handler';
import { ListFriendSourcesHandler } from './queries/list-friend-sources/list-friend-sources.handler';
import { ListSourcesHandler } from './queries/list-sources/list-sources.handler';
import { SourceDocumentsService } from './source-documents.service';
import { SourceLibraryService } from './source-library.service';
import { SourceTextService } from './text/source-text.service';
import { ReadSourceTextHandler } from './commands/read-source-text/read-source-text.handler';
import { ReadAllSourceTextsHandler } from './commands/read-all-source-texts/read-all-source-texts.handler';
import { GetSourceTextHandler } from './queries/get-source-text/get-source-text.handler';
import { SearchSourceTextHandler } from './queries/search-source-text/search-source-text.handler';
import { SourcesController } from './sources.controller';

@Module({
  imports: [ProjectsModule, FriendsModule],
  controllers: [SourcesController, ProjectSourcesController],
  providers: [
    SourceLibraryService, SourceDocumentsService, SourceTextService, ReadSourceTextHandler, ReadAllSourceTextsHandler, GetSourceTextHandler, SearchSourceTextHandler,
    AddSourceHandler, UpdateSourceHandler, DeleteSourceHandler, SetSourceFileHandler, RemoveSourceFileHandler, CopyFriendSourceHandler,
    ListSourcesHandler, ListFriendSourcesHandler, GetSourceDocumentHandler, ListProjectSourcesHandler, GetProjectSourceDocumentHandler,
  ],
  exports: [SourceLibraryService, SourceDocumentsService, SourceTextService],
})
export class SourcesModule {}
