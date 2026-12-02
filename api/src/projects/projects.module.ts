import { Module } from '@nestjs/common';
import { CreateProjectHandler } from './commands/create-project/create-project.handler';
import { DeleteProjectHandler } from './commands/delete-project/delete-project.handler';
import { PurgeDeletedProjectsHandler } from './commands/purge-deleted-projects/purge-deleted-projects.handler';
import { LeaveProjectHandler } from './commands/leave-project/leave-project.handler';
import { RenameProjectHandler } from './commands/rename-project/rename-project.handler';
import { ProjectAccessService } from './project-access.service';
import { ProjectsController } from './projects.controller';
import { ProjectsService } from './projects.service';
import { CheckProjectAccessHandler } from './queries/check-project-access/check-project-access.handler';
import { GetProjectHandler } from './queries/get-project/get-project.handler';
import { ListProjectsHandler } from './queries/list-projects/list-projects.handler';

@Module({
  controllers: [ProjectsController],
  providers: [
    ProjectsService, ProjectAccessService,
    CreateProjectHandler, RenameProjectHandler, DeleteProjectHandler, LeaveProjectHandler, PurgeDeletedProjectsHandler,
    ListProjectsHandler, GetProjectHandler, CheckProjectAccessHandler,
  ],
  exports: [ProjectsService, ProjectAccessService],
})
export class ProjectsModule {}
