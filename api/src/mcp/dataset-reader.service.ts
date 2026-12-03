import fsp from 'node:fs/promises';
import { Injectable } from '@nestjs/common';
import { DataError, dataFormatOf, readData, summarizeTable, type DataFormat, type ReadResult, type ReadSettings } from '@paperclip/core/data';
import { chartDataPrompt } from '../ai/prompts';
import { ApiError } from '../common/api-error';
import type { SessionUser } from '../common/session/session-user';
import { ProjectAccessService } from '../projects/project-access.service';
import type { SourceEntity } from '../sources/entities/source.entity';
import { SourceDocumentsService } from '../sources/source-documents.service';
import { SourceLibraryService } from '../sources/source-library.service';

const DELIMITER_NAMES: Record<string, string> = { ',': 'commas', ';': 'semicolons', '\t': 'tabs', '|': 'bars' };

/** A table read with core's reader (the browser and published pages read it the same way), or why not. */
export function readTable(data: Uint8Array | string, format: DataFormat, settings: ReadSettings = {}): ReadResult {
  try {
    return readData(data, format, settings);
  } catch (e) {
    if (e instanceof DataError) throw new ApiError('INVALID_REQUEST', `The table cannot be read: ${e.message}`);
    throw e;
  }
}

/** A table as an AI app sees it: the columns with their types and ranges, a few rows, and how it was read. */
export function describeTable(read: ReadResult): string {
  const how = read.used.path ? `the list at ${read.used.path}` : `values separated by ${DELIMITER_NAMES[read.used.delimiter] ?? read.used.delimiter}, "${read.used.decimal}" as the decimal mark`;
  const notes = read.notes.length ? `\nNotes: ${read.notes.join(' ')}` : '';
  return `${chartDataPrompt(summarizeTable(read.table))}\n\nRead as ${how}.${notes}`;
}

/**
 * The tables an AI app may read (lot 25): a source of the person's library, or one the
 * project cites when the person can open the project (a chart on a shared board may draw
 * from another member's table), whose file is a CSV, TSV or JSON table.
 */
@Injectable()
export class DatasetReader {
  constructor(
    private readonly library: SourceLibraryService,
    private readonly documents: SourceDocumentsService,
    private readonly access: ProjectAccessService,
  ) {}

  async read(user: SessionUser, sourceId: string, projectId?: string): Promise<{ source: SourceEntity; data: Buffer; format: DataFormat }> {
    const row = await this.library.get(sourceId);
    let visible = !!row && row.ownerId === user.id;
    if (row && !visible && projectId) {
      await this.access.check(projectId, { user, shareToken: null }, 'viewer');
      visible = await this.library.citedBy(projectId, sourceId);
    }
    if (!row || !visible) throw new ApiError('NOT_FOUND', 'That source is not in your library: find it with search_library, and use its id.');
    const format = row.fileMime ? dataFormatOf(row.fileMime, row.fileName ?? '') : null;
    if (!format) throw new ApiError('INVALID_REQUEST', `“${row.title}” holds no table: its file must be a CSV, TSV or JSON file.`);
    let data: Buffer;
    try {
      data = await fsp.readFile(this.documents.path(row.ownerId, row.id));
    } catch (e) {
      if ((e as NodeJS.ErrnoException).code === 'ENOENT') throw new ApiError('NOT_FOUND', `The file of “${row.title}” is missing on the server.`);
      throw e;
    }
    return { source: row, data, format };
  }
}
