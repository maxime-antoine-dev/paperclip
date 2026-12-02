import { CommandHandler, type ICommandHandler } from '@nestjs/cqrs';
import { DataSource } from 'typeorm';
import { emptyBoard, TEMPLATES } from '@paperclip/core/model';
import { ProjectsService, projectTitle } from '../../projects.service';
import type { ProjectCreatedDto } from '../../dto/project.dto';
import { CreateProjectCommand } from './create-project.command';

@CommandHandler(CreateProjectCommand)
export class CreateProjectHandler implements ICommandHandler<CreateProjectCommand, ProjectCreatedDto> {
  constructor(
    private readonly dataSource: DataSource,
    private readonly projects: ProjectsService,
  ) {}

  async execute({ user, title, template }: CreateProjectCommand): Promise<ProjectCreatedDto> {
    const name = projectTitle(title);
    const tpl = TEMPLATES.find((t) => t.id === template) ?? TEMPLATES[0];
    const project = await this.dataSource.transaction((m) => this.projects.create(m, user.id, name, emptyBoard([...tpl.topics])));
    return { project: { id: project.id, title: project.title }, warnings: [] };
  }
}
