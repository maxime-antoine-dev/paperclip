import { CommandHandler, type ICommandHandler } from '@nestjs/cqrs';
import { DataSource } from 'typeorm';
import { emptyBoard } from '@paperclip/core/model';
import { defaultWriting, presetOf } from '@paperclip/core/writing';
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
    // A preset (lot 4) gives the starting topics and the writing settings.
    const preset = presetOf(typeof template === 'string' ? template : undefined);
    const board = emptyBoard(preset.topics, defaultWriting(preset.id));
    const project = await this.dataSource.transaction((m) => this.projects.create(m, user.id, name, board));
    return { project: { id: project.id, title: project.title }, warnings: [] };
  }
}
