import { Module } from '@nestjs/common';
import { FriendsModule } from '../friends/friends.module';
import { ProjectsModule } from '../projects/projects.module';
import { SourcesModule } from '../sources/sources.module';
import { PublishHandler } from './commands/publish/publish.handler';
import { UnpublishHandler } from './commands/unpublish/unpublish.handler';
import { MovePublicationWithProjectHandler } from './events/move-publication-with-project.handler';
import { UnpublishDeletedProjectHandler } from './events/unpublish-deleted-project.handler';
import { FriendArticlesController } from './friend-articles.controller';
import { ListFriendArticlesHandler } from './queries/list-friend-articles/list-friend-articles.handler';
import { PublicationFilesService } from './publication-files.service';
import { PublishingController } from './publishing.controller';
import { PublishingService } from './publishing.service';
import { GetPublicationHandler } from './queries/get-publication/get-publication.handler';
import { GetPublishedFileHandler } from './queries/get-published-file/get-published-file.handler';
import { GetPublishedPageHandler } from './queries/get-published-page/get-published-page.handler';
import { ReaderController } from './reader.controller';

@Module({
  imports: [ProjectsModule, SourcesModule, FriendsModule],
  controllers: [PublishingController, ReaderController, FriendArticlesController],
  providers: [
    PublishingService, PublicationFilesService, PublishHandler, UnpublishHandler, GetPublicationHandler, GetPublishedPageHandler,
    GetPublishedFileHandler, UnpublishDeletedProjectHandler, ListFriendArticlesHandler, MovePublicationWithProjectHandler,
  ],
  // Moderation asks who may read a page before taking a report of it (lot 7).
  exports: [PublishingService],
})
export class PublishingModule {}
