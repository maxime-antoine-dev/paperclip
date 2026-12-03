import { Inject } from '@nestjs/common';
import { CommandBus, CommandHandler, type ICommandHandler } from '@nestjs/cqrs';
import { dataFormatOf, type DataFormat } from '@paperclip/core/data';
import type { Source } from '@paperclip/core/sources';
import { ApiError } from '../../../common/api-error';
import { PublicFetch } from '../../../common/fetch/public-fetch';
import { QuotaService } from '../../../quota/quota.service';
import type { UploadedFileData } from '../../../common/uploads/file-upload.interceptor';
import { CONFIG, type Config } from '../../../config/config';
import { AddSourceCommand } from '../../../sources/commands/add-source/add-source.command';
import { describeTable, readTable } from '../../dataset-reader.service';
import { AddDatasetCommand } from './add-dataset.command';

export type AddedDataset = { source: Source; table: string };

/** JSON when the text starts like JSON, else delimited text: the reader guesses the separator. */
const formatOfText = (text: string): DataFormat => (/^\s*[[{]/.test(text) ? 'json' : 'csv');

/**
 * Reads the table before anything is stored, so a file paperclip cannot read never lands in
 * the library; then adds it as a new source with its file (never reusing one with the same
 * link, whose file it would replace). Answers the table as the app will chart it.
 */
@CommandHandler(AddDatasetCommand)
export class AddDatasetHandler implements ICommandHandler<AddDatasetCommand, AddedDataset> {
  constructor(
    @Inject(CONFIG) private readonly config: Config,
    private readonly fetcher: PublicFetch,
    private readonly quota: QuotaService,
    private readonly commands: CommandBus,
  ) {}

  async execute({ user, fields, input }: AddDatasetCommand): Promise<AddedDataset> {
    const title = typeof fields.title === 'string' ? fields.title.trim() : '';
    if (!title) throw new ApiError('INVALID_REQUEST', 'Give the table a title.');
    let data: Buffer;
    let name = '';
    let format: DataFormat;
    if ('text' in input) {
      data = Buffer.from(input.text, 'utf8');
      if (!input.text.trim()) throw new ApiError('INVALID_REQUEST', 'The table is empty.');
      if (data.length > this.config.maxDocumentBytes) throw new ApiError('TOO_LARGE', `Documents are limited to ${Math.round(this.config.maxDocumentBytes / 1048576)} MB.`);
      format = formatOfText(input.text);
    } else {
      // A full library is refused before the download, not after it.
      await this.quota.assertRoom(user.id, 'yours');
      const got = await this.fetcher.get(input.file.link, this.config.maxDocumentBytes, user.id);
      data = got.data;
      name = input.file.name || got.name;
      format = dataFormatOf(got.mime, name) ?? formatOfText(data.subarray(0, 64).toString('utf8'));
    }
    const read = readTable(new Uint8Array(data), format);
    const tsv = read.used.delimiter === '\t' && format === 'csv';
    const ext = format === 'json' ? 'json' : tsv ? 'tsv' : 'csv';
    const base = (name.replace(/\.(csv|tsv|tab|json|txt)$/i, '') || title).replace(/[^\p{L}\p{N}._\- ()]+/gu, '_').slice(0, 150);
    const file = {
      buffer: data, size: data.length, originalname: `${base}.${ext}`,
      mimetype: format === 'json' ? 'application/json' : tsv ? 'text/tab-separated-values' : 'text/csv',
    } as UploadedFileData;
    const { source } = await this.commands.execute<AddSourceCommand, { source: Source; reused: boolean }>(
      new AddSourceCommand(user, { source: JSON.stringify({ ...fields, title, kind: 'statistics' }), reuse: 'false' }, true, file),
    );
    return { source, table: describeTable(read) };
  }
}
