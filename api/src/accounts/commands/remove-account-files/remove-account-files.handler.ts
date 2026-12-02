import fsp from 'node:fs/promises';
import path from 'node:path';
import { Inject } from '@nestjs/common';
import { CommandHandler, type ICommandHandler } from '@nestjs/cqrs';
import { CONFIG, type Config } from '../../../config/config';
import { ProjectsService } from '../../../projects/projects.service';
import { SourceDocumentsService } from '../../../sources/source-documents.service';
import { RemoveAccountFilesCommand } from './remove-account-files.command';

@CommandHandler(RemoveAccountFilesCommand)
export class RemoveAccountFilesHandler implements ICommandHandler<RemoveAccountFilesCommand, void> {
  constructor(
    @Inject(CONFIG) private readonly config: Config,
    private readonly projects: ProjectsService,
    private readonly documents: SourceDocumentsService,
  ) {}

  async execute({ userId }: RemoveAccountFilesCommand): Promise<void> {
    for (const pid of await this.projects.ownedIds(userId)) {
      await fsp.rm(path.join(this.config.dataDir, 'uploads', pid), { recursive: true, force: true });
    }
    await this.documents.removeLibrary(userId);
  }
}
