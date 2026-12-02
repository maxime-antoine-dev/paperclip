import { CommandHandler, type ICommandHandler } from '@nestjs/cqrs';
import { DataSource } from 'typeorm';
import { AI_PROVIDER_IDS, chatModels, suggestedModel, type AiProviderId } from '@paperclip/core/ai';
import { ApiError } from '../../../common/api-error';
import { nowIso } from '../../../common/ids';
import { aiError, AiConnectionsService, newConnectionId, type AiConnectionView } from '../../ai-connections.service';
import { AiConnectionEntity } from '../../entities/ai-connection.entity';
import { AddConnectionCommand } from './add-connection.command';

export type AddedConnection = { connection: AiConnectionView; models: string[] };

const MAX_CONNECTIONS = 10;

/**
 * Checks the key by listing the models it can use (nothing is saved if the provider refuses
 * it), then saves it sealed. The first connection of an account becomes its default.
 */
@CommandHandler(AddConnectionCommand)
export class AddConnectionHandler implements ICommandHandler<AddConnectionCommand, AddedConnection> {
  constructor(
    private readonly dataSource: DataSource,
    private readonly connections: AiConnectionsService,
  ) {}

  async execute({ user, body }: AddConnectionCommand): Promise<AddedConnection> {
    const provider = body.provider;
    if (typeof provider !== 'string' || !AI_PROVIDER_IDS.has(provider)) throw new ApiError('INVALID_REQUEST', 'Pick a provider: anthropic, openai, openrouter or ollama.');
    const p = provider as AiProviderId;
    const key = p === 'ollama' ? '' : typeof body.key === 'string' ? body.key.trim() : '';
    if (p !== 'ollama' && (key.length < 8 || key.length > 400 || /\s/.test(key))) throw new ApiError('INVALID_REQUEST', 'Paste the whole API key.');

    let models: string[];
    try {
      models = chatModels(await this.connections.provider(p, key, '').listModels(AbortSignal.timeout(20_000)), p);
    } catch (e) {
      throw aiError(e);
    }
    const asked = typeof body.model === 'string' ? body.model.trim() : '';
    const model = asked && models.includes(asked) ? asked : suggestedModel(p, models);
    if (!model) throw new ApiError('AI_BAD_REQUEST', p === 'ollama' ? 'Ollama on this server has no model yet. Ask whoever runs it to pull one.' : 'This key cannot use any chat model.');

    const id = newConnectionId();
    const row = await this.dataSource.transaction(async (m) => {
      const count = await m.countBy(AiConnectionEntity, { userId: user.id });
      if (count >= MAX_CONNECTIONS) throw new ApiError('INVALID_REQUEST', `At most ${MAX_CONNECTIONS} AI connections per account.`);
      const entity = m.create(AiConnectionEntity, {
        id, userId: user.id, provider: p, model,
        keySealed: key ? this.connections.sealKey(id, user.id, key) : '',
        keyHint: key ? key.slice(-4) : '',
        isDefault: count === 0 ? 1 : 0,
        createdAt: nowIso(), lastUsedAt: null,
      });
      await m.insert(AiConnectionEntity, entity);
      return entity;
    });
    return { connection: this.connections.view(row), models };
  }
}
