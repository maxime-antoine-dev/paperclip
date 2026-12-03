import { CommandHandler, type ICommandHandler } from '@nestjs/cqrs';
import { ApiError } from '../../../common/api-error';
import { ProjectAccessService } from '../../../projects/project-access.service';
import type { SourceEntity } from '../../entities/source.entity';
import { SourceLibraryService } from '../../source-library.service';
import { SourceTextService, type SourceTextView } from '../../text/source-text.service';
import { ReadSourceTextCommand } from './read-source-text.command';

/** What a read gives back: the source, and where its text stands. */
export type ReadSourceTextResult = { source: SourceEntity; text: SourceTextView };

@CommandHandler(ReadSourceTextCommand)
export class ReadSourceTextHandler implements ICommandHandler<ReadSourceTextCommand, ReadSourceTextResult> {
  constructor(
    private readonly library: SourceLibraryService,
    private readonly texts: SourceTextService,
    private readonly access: ProjectAccessService,
  ) {}

  async execute({ user, sourceId, projectId }: ReadSourceTextCommand): Promise<ReadSourceTextResult> {
    const row = await this.library.get(sourceId);
    let visible = !!row && row.ownerId === user.id;
    if (row && !visible && projectId) {
      await this.access.check(projectId, { user, shareToken: null }, 'viewer');
      visible = await this.library.citedBy(projectId, sourceId);
    }
    if (!row || !visible) throw new ApiError('NOT_FOUND', 'That source is not in your library, nor cited by the project.');
    let text = await this.texts.view(row);
    if (text.status === 'reading') {
      await this.texts.schedule(row.id);
      text = await this.texts.view((await this.library.get(sourceId)) ?? row);
    }
    return { source: row, text };
  }
}
