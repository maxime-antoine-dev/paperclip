import { CommandHandler, EventBus, type ICommandHandler } from '@nestjs/cqrs';
import { DataSource } from 'typeorm';
import type { Source } from '@paperclip/core/sources';
import { CitedSourcesChangedEvent } from '../../events/cited-sources-changed.event';
import { ownSource } from '../../own-source';
import { SourceDocumentsService } from '../../source-documents.service';
import { SourceLibraryService } from '../../source-library.service';
import { RemoveSourceFileCommand } from './remove-source-file.command';

@CommandHandler(RemoveSourceFileCommand)
export class RemoveSourceFileHandler implements ICommandHandler<RemoveSourceFileCommand, { source: Source }> {
  constructor(
    private readonly dataSource: DataSource,
    private readonly library: SourceLibraryService,
    private readonly documents: SourceDocumentsService,
    private readonly events: EventBus,
  ) {}

  async execute({ user, sourceId }: RemoveSourceFileCommand): Promise<{ source: Source }> {
    const row = ownSource(await this.library.get(sourceId), user);
    const source = await this.documents.detach(row.ownerId, row.id, () =>
      this.dataSource.transaction((m) => this.library.setFile(m, row.id, null)));
    this.library.freed(row.ownerId);
    this.events.publish(new CitedSourcesChangedEvent(await this.library.projectsCiting(row.id)));
    return { source };
  }
}
