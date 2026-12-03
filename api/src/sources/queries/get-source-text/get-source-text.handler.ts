import { type IQueryHandler, QueryHandler } from '@nestjs/cqrs';
import { ownSource } from '../../own-source';
import { SourceLibraryService } from '../../source-library.service';
import { SourceTextService, type SourceTextView } from '../../text/source-text.service';
import { GetSourceTextQuery } from './get-source-text.query';

@QueryHandler(GetSourceTextQuery)
export class GetSourceTextHandler implements IQueryHandler<GetSourceTextQuery, SourceTextView> {
  constructor(
    private readonly library: SourceLibraryService,
    private readonly texts: SourceTextService,
  ) {}

  async execute({ user, sourceId }: GetSourceTextQuery): Promise<SourceTextView> {
    return this.texts.view(ownSource(await this.library.get(sourceId), user));
  }
}
