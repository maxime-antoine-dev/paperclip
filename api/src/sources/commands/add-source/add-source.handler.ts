import { CommandHandler, type ICommandHandler } from '@nestjs/cqrs';
import { DataSource } from 'typeorm';
import { completeSource, duplicateIndex, findDuplicate, titleFromFileName, type Source } from '@paperclip/core/sources';
import { ApiError } from '../../../common/api-error';
import { QuotaService } from '../../../quota/quota.service';
import { SourceDocumentsService, type DocumentUpload } from '../../source-documents.service';
import { SourceTextService } from '../../text/source-text.service';
import { SourceLibraryService, sourceOf } from '../../source-library.service';
import { AddSourceCommand } from './add-source.command';

const isObj = (v: unknown): v is Record<string, unknown> => typeof v === 'object' && v !== null && !Array.isArray(v);

@CommandHandler(AddSourceCommand)
export class AddSourceHandler implements ICommandHandler<AddSourceCommand, { source: Source; reused: boolean }> {
  constructor(
    private readonly dataSource: DataSource,
    private readonly library: SourceLibraryService,
    private readonly documents: SourceDocumentsService,
    private readonly quota: QuotaService,
    private readonly texts: SourceTextService,
  ) {}

  async execute({ user, body, form, file }: AddSourceCommand): Promise<{ source: Source; reused: boolean }> {
    let input: Record<string, unknown> = {};
    let reuse: boolean;
    let up: DocumentUpload | null = null;
    if (form) {
      if (file) up = this.documents.read(file);
      if (typeof body.source === 'string' && body.source) {
        const parsed: unknown = JSON.parse(body.source);
        if (isObj(parsed)) input = parsed;
      }
      reuse = body.reuse === 'true';
    } else {
      if (isObj(body.source)) input = body.source;
      reuse = body.reuse === true;
    }
    if (!up && !Object.keys(input).length) throw new ApiError('INVALID_REQUEST', 'Send the fields of the source, a document, or both.');
    if (up && !input.title) input = { ...input, title: titleFromFileName(up.name) };
    const fields = completeSource(input, { fileName: up?.name, mime: up?.mime });
    if (!fields.title && !fields.url) throw new ApiError('INVALID_SOURCE', 'A source needs a title or a link.');
    if (reuse) {
      const byKeys = findDuplicate(fields, duplicateIndex(await this.library.keysOf(user.id)));
      const dup = byKeys ? await this.library.get(byKeys.id) : up ? await this.library.byFileHash(user.id, up.hash) : null;
      if (dup) return { source: sourceOf(dup), reused: true };
    }
    return this.library.withRoom(user.id, fields, async () => {
      const sid = this.library.newId();
      const counted = up ? await this.quota.read(user.id) : null;
      // The file first, outside the transaction: a transaction awaits the database and nothing else.
      if (up) await this.documents.save(user.id, sid, up);
      try {
        const source = await this.dataSource.transaction(async (m) => {
          if (up && counted) await this.quota.check(m, counted, up.size, 'yours');
          return this.library.create(m, user.id, fields, up, sid);
        });
        // Lot 33: its text is read in the background.
        if (up) void this.texts.schedule(sid);
        return { source, reused: false };
      } catch (e) {
        if (up) await this.documents.remove(user.id, sid);
        throw e;
      }
    });
  }
}
