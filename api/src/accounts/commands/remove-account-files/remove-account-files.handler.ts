import fsp from 'node:fs/promises';
import path from 'node:path';
import { Inject } from '@nestjs/common';
import { CommandHandler, type ICommandHandler } from '@nestjs/cqrs';
import { DataSource, In } from 'typeorm';
import { CONFIG, type Config } from '../../../config/config';
import { ProjectsService } from '../../../projects/projects.service';
import { PublicationEntity } from '../../../publishing/entities/publication.entity';
import { SourceDocumentsService } from '../../../sources/source-documents.service';
import { RemoveAccountFilesCommand } from './remove-account-files.command';

@CommandHandler(RemoveAccountFilesCommand)
export class RemoveAccountFilesHandler implements ICommandHandler<RemoveAccountFilesCommand, void> {
  constructor(
    @Inject(CONFIG) private readonly config: Config,
    private readonly projects: ProjectsService,
    private readonly documents: SourceDocumentsService,
    private readonly dataSource: DataSource,
  ) {}

  async execute({ userId }: RemoveAccountFilesCommand): Promise<void> {
    const owned = await this.projects.ownedIds(userId);
    for (const pid of owned) {
      await fsp.rm(path.join(this.config.dataDir, 'uploads', pid), { recursive: true, force: true });
    }
    // Their published pieces' files (lot 9): copies of the pictures and the charts' stills.
    const published = owned.length ? await this.dataSource.manager.find(PublicationEntity, { select: { id: true }, where: { projectId: In(owned) } }) : [];
    for (const p of published) await fsp.rm(path.join(this.config.dataDir, 'published', p.id), { recursive: true, force: true });
    await this.documents.removeLibrary(userId);
  }
}
