import { type IQueryHandler, QueryHandler } from '@nestjs/cqrs';
import { chatModels } from '@paperclip/core/ai';
import { aiError, AiConnectionsService } from '../../ai-connections.service';
import { ListModelsQuery } from './list-models.query';

/** The chat models a connection can use, asked of the provider each time. */
@QueryHandler(ListModelsQuery)
export class ListModelsHandler implements IQueryHandler<ListModelsQuery, { models: string[] }> {
  constructor(private readonly connections: AiConnectionsService) {}

  async execute({ userId, connectionId }: ListModelsQuery): Promise<{ models: string[] }> {
    const { ai, provider } = connectionId
      ? await this.connections.resolve(userId, connectionId).then((r) => ({ ai: r.ai, provider: r.row.provider }))
      : { ai: this.connections.provider('ollama', '', ''), provider: 'ollama' as const };
    try {
      return { models: chatModels(await ai.listModels(AbortSignal.timeout(20_000)), provider) };
    } catch (e) {
      throw aiError(e);
    }
  }
}
