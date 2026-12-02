import { Body, Controller, Delete, Get, HttpCode, Param, Patch, Post } from '@nestjs/common';
import { CommandBus, QueryBus } from '@nestjs/cqrs';
import { ApiCreatedResponse, ApiOkResponse, ApiOperation, ApiTags } from '@nestjs/swagger';
import { OK, OkDto } from '../common/dto/ok.dto';
import { CurrentUser, Viewer } from '../common/session/session.decorators';
import type { SessionUser, Viewer as ViewerType } from '../common/session/session-user';
import { ImportBoardCommand } from '../exchange/commands/import-board/import-board.command';
import { CreateProjectCommand } from './commands/create-project/create-project.command';
import { DeleteProjectCommand } from './commands/delete-project/delete-project.command';
import { LeaveProjectCommand } from './commands/leave-project/leave-project.command';
import { RenameProjectCommand } from './commands/rename-project/rename-project.command';
import { CreateProjectDto, ProjectCreatedDto, ProjectDetailDto, ProjectListDto, RenameProjectDto } from './dto/project.dto';
import { GetProjectQuery } from './queries/get-project/get-project.query';
import { ListProjectsQuery } from './queries/list-projects/list-projects.query';

@ApiTags('Projects')
@Controller('projects')
export class ProjectsController {
  constructor(
    private readonly commands: CommandBus,
    private readonly queries: QueryBus,
  ) {}

  @ApiOperation({ summary: 'The projects you can open, most recently changed first' })
  @ApiOkResponse({ type: ProjectListDto })
  @Get()
  list(@CurrentUser() user: SessionUser): Promise<ProjectListDto> {
    return this.queries.execute(new ListProjectsQuery(user.id));
  }

  @ApiOperation({ summary: 'Create a project from a template, or from a board file with `import`' })
  @ApiCreatedResponse({ type: ProjectCreatedDto })
  @Post()
  create(@CurrentUser() user: SessionUser, @Body() dto: CreateProjectDto): Promise<ProjectCreatedDto> {
    return dto.import != null
      ? this.commands.execute(new ImportBoardCommand(user, dto.import, dto.title))
      : this.commands.execute(new CreateProjectCommand(user, dto.title, dto.template, dto.language));
  }

  @ApiOperation({ summary: 'A project with its board and version. A share-link token gives view access' })
  @ApiOkResponse({ type: ProjectDetailDto })
  @Get(':id')
  get(@Param('id') id: string, @Viewer() viewer: ViewerType): Promise<ProjectDetailDto> {
    return this.queries.execute(new GetProjectQuery(id, viewer));
  }

  @ApiOperation({ summary: 'Rename a project (editors)' })
  @ApiOkResponse({ type: OkDto })
  @Patch(':id')
  async rename(@Param('id') id: string, @Viewer() viewer: ViewerType, @Body() dto: RenameProjectDto): Promise<OkDto> {
    await this.commands.execute(new RenameProjectCommand(id, viewer, dto.title));
    return OK;
  }

  @ApiOperation({ summary: 'Delete a project for everyone (owner)' })
  @ApiOkResponse({ type: OkDto })
  @Delete(':id')
  async remove(@Param('id') id: string, @Viewer() viewer: ViewerType): Promise<OkDto> {
    await this.commands.execute(new DeleteProjectCommand(id, viewer));
    return OK;
  }

  @ApiOperation({ summary: 'Leave a project shared with you' })
  @ApiOkResponse({ type: OkDto })
  @Post(':id/leave')
  @HttpCode(200)
  async leave(@Param('id') id: string, @CurrentUser() user: SessionUser, @Viewer() viewer: ViewerType): Promise<OkDto> {
    await this.commands.execute(new LeaveProjectCommand(id, { ...viewer, user }));
    return OK;
  }
}
