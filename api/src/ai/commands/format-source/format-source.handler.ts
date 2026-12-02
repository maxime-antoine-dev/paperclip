import { CommandHandler, type ICommandHandler } from '@nestjs/cqrs';
import { extractJson, ImportError, readImport } from '@paperclip/core/exchange';
import type { SourceFields } from '@paperclip/core/sources';
import { ApiError } from '../../../common/api-error';
import { ownSource } from '../../../sources/own-source';
import { SourceLibraryService, sourceOf } from '../../../sources/source-library.service';
import { aiError, AiConnectionsService } from '../../ai-connections.service';
import { FORMAT_SOURCE_SYSTEM, formatSourcePrompt } from '../../prompts';
import { FormatSourceCommand } from './format-source.command';

export type FormattedSource = { fields: SourceFields; notes: string[]; model: string };

const isObj = (v: unknown): v is Record<string, unknown> => typeof v === 'object' && v !== null && !Array.isArray(v);

/**
 * Asks the person's AI for clean citation fields. Nothing is saved: the app shows the
 * answer as a diff, and the person keeps what they want with an ordinary edit.
 */
@CommandHandler(FormatSourceCommand)
export class FormatSourceHandler implements ICommandHandler<FormatSourceCommand, FormattedSource> {
  constructor(
    private readonly connections: AiConnectionsService,
    private readonly library: SourceLibraryService,
  ) {}

  async execute({ user, body }: FormatSourceCommand): Promise<FormattedSource> {
    let prompt: string;
    if (typeof body.sourceId === 'string') {
      const { id: _id, file: _f, createdAt: _c, updatedAt: _u, note: _n, visibility: _v, tags: _t, ...fields } = sourceOf(ownSource(await this.library.get(body.sourceId), user));
      prompt = formatSourcePrompt({ fields });
    } else if (typeof body.text === 'string' && body.text.trim()) {
      if (body.text.length > 4000) throw new ApiError('INVALID_REQUEST', 'Paste one reference, at most 4000 characters.');
      prompt = formatSourcePrompt({ text: body.text.trim() });
    } else {
      throw new ApiError('INVALID_REQUEST', 'Paste a reference or a link.');
    }
    const { row, ai } = await this.connections.resolve(user.id, typeof body.connectionId === 'string' ? body.connectionId : null);
    let answer: string;
    try {
      answer = await ai.json({ system: FORMAT_SOURCE_SYSTEM, prompt, signal: AbortSignal.timeout(90_000) });
    } catch (e) {
      throw aiError(e);
    }
    await this.connections.touch(row.id);
    try {
      const raw = extractJson(answer);
      const draft = readImport(isObj(raw) && !('sources' in raw) && !('references' in raw) ? [raw] : raw);
      const source = draft.sources[0];
      if (!source) throw new ImportError('The answer held no source.');
      return { fields: source.fields, notes: [...draft.warnings, ...source.warnings], model: row.model };
    } catch (e) {
      if (e instanceof ImportError) throw new ApiError('AI_BAD_REQUEST', `The AI's answer could not be read: ${e.message}`);
      throw e;
    }
  }
}
