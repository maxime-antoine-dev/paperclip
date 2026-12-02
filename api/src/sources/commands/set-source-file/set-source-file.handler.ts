import { CommandHandler, EventBus, type ICommandHandler } from '@nestjs/cqrs';
import { DataSource } from 'typeorm';
import type { Source } from '@paperclip/core/sources';
import { ApiError } from '../../../common/api-error';
import { QuotaService } from '../../../quota/quota.service';
import { CitedSourcesChangedEvent } from '../../events/cited-sources-changed.event';
import { ownSource } from '../../own-source';
import { SourceDocumentsService } from '../../source-documents.service';
import { SourceLibraryService } from '../../source-library.service';
import { SetSourceFileCommand } from './set-source-file.command';

@CommandHandler(SetSourceFileCommand)
export class SetSourceFileHandler implements ICommandHandler<SetSourceFileCommand, { source: Source }> {
  constructor(
    private readonly dataSource: DataSource,
    private readonly library: SourceLibraryService,
    private readonly documents: SourceDocumentsService,
    private readonly events: EventBus,
    private readonly quota: QuotaService,
  ) {}

  async execute({ user, sourceId, file }: SetSourceFileCommand): Promise<{ source: Source }> {
    const row = ownSource(await this.library.get(sourceId), user);
    if (!file) throw new ApiError('INVALID_REQUEST', 'Send the document as the "file" field.');
    const up = this.documents.read(file);
    // The document replaces the one it had, if any.
    await this.quota.check(row.ownerId, up.size - (row.fileSize ?? 0), 'yours');
    // The file swap stays outside the transaction, and is undone if the row cannot follow.
    const source = await this.documents.replace(row.ownerId, row.id, up, () =>
      this.dataSource.transaction((m) => this.library.setFile(m, row.id, up)));
    this.events.publish(new CitedSourcesChangedEvent(await this.library.projectsCiting(row.id)));
    return { source };
  }
}
