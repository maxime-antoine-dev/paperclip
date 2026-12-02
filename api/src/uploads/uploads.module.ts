import { Module } from '@nestjs/common';
import { ProjectsModule } from '../projects/projects.module';
import { UploadImageHandler } from './commands/upload-image/upload-image.handler';
import { GetImageHandler } from './queries/get-image/get-image.handler';
import { UploadsController } from './uploads.controller';

@Module({
  imports: [ProjectsModule],
  controllers: [UploadsController],
  providers: [UploadImageHandler, GetImageHandler],
})
export class UploadsModule {}
