import { Module } from '@nestjs/common';
import { ProjectsModule } from '../projects/projects.module';
import { ActivityController } from './activity.controller';
import { GetActivityHandler } from './queries/get-activity/get-activity.handler';

@Module({
  imports: [ProjectsModule],
  controllers: [ActivityController],
  providers: [GetActivityHandler],
})
export class ActivityModule {}
