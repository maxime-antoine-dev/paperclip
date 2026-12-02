import { CommandHandler, EventBus, type ICommandHandler } from '@nestjs/cqrs';
import { DataSource } from 'typeorm';
import { cleanSourceFields, type Source, type SourceFields } from '@paperclip/core/sources';
import { ApiError } from '../../../common/api-error';
import { CitedSourcesChangedEvent } from '../../events/cited-sources-changed.event';
import { ownSource } from '../../own-source';
import { SourceLibraryService, sourceOf } from '../../source-library.service';
import { UpdateSourceCommand } from './update-source.command';

const isObj = (v: unknown): v is Record<string, unknown> => typeof v === 'object' && v !== null && !Array.isArray(v);

@CommandHandler(UpdateSourceCommand)
export class UpdateSourceHandler implements ICommandHandler<UpdateSourceCommand, { source: Source }> {
  constructor(
    private readonly dataSource: DataSource,
    private readonly library: SourceLibraryService,
    private readonly events: EventBus,
  ) {}

  async execute({ user, sourceId, body }: UpdateSourceCommand): Promise<{ source: Source }> {
    const row = ownSource(await this.library.get(sourceId), user);
    const patch = cleanSourceFields(isObj(body.source) ? body.source : body);
    if (patch.kind !== undefined && patch.kindUnsure === undefined) patch.kindUnsure = false;
    const { id: _id, file: _file, createdAt: _c, updatedAt: _u, ...current } = sourceOf(row);
    const next: SourceFields = { ...current, ...patch };
    if (!next.title && !next.url) throw new ApiError('INVALID_SOURCE', 'A source needs a title or a link.');
    const source = await this.library.withRoom(user.id, patch, () => this.dataSource.transaction((m) => this.library.update(m, row.id, next)));
    this.events.publish(new CitedSourcesChangedEvent(await this.library.projectsCiting(row.id)));
    return { source };
  }
}
