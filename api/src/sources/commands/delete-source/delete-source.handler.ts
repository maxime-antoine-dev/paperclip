import { CommandHandler, EventBus, type ICommandHandler } from '@nestjs/cqrs';
import { DataSource } from 'typeorm';
import { SourceEntity } from '../../entities/source.entity';
import { CitedSourcesChangedEvent } from '../../events/cited-sources-changed.event';
import { ownSource } from '../../own-source';
import { SourceDocumentsService } from '../../source-documents.service';
import { SourceLibraryService } from '../../source-library.service';
import { DeleteSourceCommand } from './delete-source.command';

@CommandHandler(DeleteSourceCommand)
export class DeleteSourceHandler implements ICommandHandler<DeleteSourceCommand, void> {
  constructor(
    private readonly dataSource: DataSource,
    private readonly library: SourceLibraryService,
    private readonly documents: SourceDocumentsService,
    private readonly events: EventBus,
  ) {}

  async execute({ user, sourceId }: DeleteSourceCommand): Promise<void> {
    const row = ownSource(await this.library.get(sourceId), user);
    const citing = await this.library.projectsCiting(row.id);
    // project_source rows go with it (foreign key cascade).
    await this.dataSource.transaction((m) => m.delete(SourceEntity, { id: row.id }));
    await this.documents.remove(row.ownerId, row.id);
    this.library.freed(row.ownerId);
    this.events.publish(new CitedSourcesChangedEvent(citing));
  }
}
