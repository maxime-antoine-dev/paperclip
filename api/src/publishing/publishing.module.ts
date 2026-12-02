import { Module } from '@nestjs/common';
import { ProjectsModule } from '../projects/projects.module';
import { SourcesModule } from '../sources/sources.module';
import { PublishHandler } from './commands/publish/publish.handler';
import { UnpublishHandler } from './commands/unpublish/unpublish.handler';
import { UnpublishDeletedProjectHandler } from './events/unpublish-deleted-project.handler';
import { PublicationFilesService } from './publication-files.service';
import { PublishingController } from './publishing.controller';
import { PublishingService } from './publishing.service';
import { GetPublicationHandler } from './queries/get-publication/get-publication.handler';
import { GetPublishedFileHandler } from './queries/get-published-file/get-published-file.handler';
import { GetPublishedPageHandler } from './queries/get-published-page/get-published-page.handler';
import { ReaderController } from './reader.controller';

@Module({
  imports: [ProjectsModule, SourcesModule],
  controllers: [PublishingController, ReaderController],
  providers: [
    PublishingService, PublicationFilesService, PublishHandler, UnpublishHandler, GetPublicationHandler, GetPublishedPageHandler,
    GetPublishedFileHandler, UnpublishDeletedProjectHandler,
  ],
})
export class PublishingModule {}
