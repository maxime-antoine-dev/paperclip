import { CommandHandler, type ICommandHandler } from '@nestjs/cqrs';
import { DataSource } from 'typeorm';
import { emptyBoard } from '@paperclip/core/model';
import { defaultWriting, isPieceLang, presetOf, presetTopics, type Writing } from '@paperclip/core/writing';
import { QuotaService } from '../../../quota/quota.service';
import { ProjectsService, projectTitle } from '../../projects.service';
import type { ProjectCreatedDto } from '../../dto/project.dto';
import { CreateProjectCommand } from './create-project.command';

@CommandHandler(CreateProjectCommand)
export class CreateProjectHandler implements ICommandHandler<CreateProjectCommand, ProjectCreatedDto> {
  constructor(
    private readonly dataSource: DataSource,
    private readonly projects: ProjectsService,
    private readonly quota: QuotaService,
  ) {}

  async execute({ user, title, template, language }: CreateProjectCommand): Promise<ProjectCreatedDto> {
    const name = projectTitle(title);
    // A preset (lot 4) gives the starting topics and the writing settings, in the piece's
    // language (lot 6).
    const preset = presetOf(typeof template === 'string' ? template : undefined);
    const lang = typeof language === 'string' ? language : undefined;
    const writing = defaultWriting(preset.id, lang);
    // Without a language, none is chosen: its AI follows the material, as before lot 6, and
    // it reads as English. The web app always sends one.
    if (!isPieceLang(lang)) delete (writing as Partial<Writing>).language;
    const board = emptyBoard(presetTopics(preset.id, writing.language), writing);
    const counted = await this.quota.read(user.id);
    const project = await this.dataSource.transaction(async (m) => {
      await this.quota.check(m, counted, Buffer.byteLength(JSON.stringify(board)), 'yours');
      return this.projects.create(m, user.id, name, board);
    });
    return { project: { id: project.id, title: project.title }, warnings: [] };
  }
}
