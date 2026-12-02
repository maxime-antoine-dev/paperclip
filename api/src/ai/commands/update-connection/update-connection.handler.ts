import { CommandHandler, type ICommandHandler } from '@nestjs/cqrs';
import { DataSource } from 'typeorm';
import { chatModels } from '@paperclip/core/ai';
import { ApiError } from '../../../common/api-error';
import { aiError, AiConnectionsService, type AiConnectionView } from '../../ai-connections.service';
import { AiConnectionEntity } from '../../entities/ai-connection.entity';
import { UpdateConnectionCommand } from './update-connection.command';

/**
 * Picks another model, makes a connection the default, or replaces its key. A key and a model
 * are checked with the provider first: the key must work and offer the model.
 */
@CommandHandler(UpdateConnectionCommand)
export class UpdateConnectionHandler implements ICommandHandler<UpdateConnectionCommand, { connection: AiConnectionView }> {
  constructor(
    private readonly dataSource: DataSource,
    private readonly connections: AiConnectionsService,
  ) {}

  async execute({ user, id, body }: UpdateConnectionCommand): Promise<{ connection: AiConnectionView }> {
    const row = await this.dataSource.getRepository(AiConnectionEntity).findOneBy({ id, userId: user.id });
    if (!row) throw new ApiError('NOT_FOUND', 'That AI connection no longer exists.');
    const patch: Partial<AiConnectionEntity> = {};
    let models: string[] | null = null;
    if (body.key !== undefined) {
      if (row.provider === 'ollama') throw new ApiError('INVALID_REQUEST', 'Ollama takes no key.');
      const key = typeof body.key === 'string' ? body.key.trim() : '';
      if (key.length < 8 || key.length > 400 || /\s/.test(key)) throw new ApiError('INVALID_REQUEST', 'Paste the whole API key.');
      try {
        models = chatModels(await this.connections.provider(row.provider, key, row.model).listModels(AbortSignal.timeout(20_000)), row.provider);
      } catch (e) {
        throw aiError(e);
      }
      patch.keySealed = this.connections.sealKey(row.id, user.id, key);
      patch.keyHint = key.slice(-4);
    }
    if (body.model !== undefined) {
      if (typeof body.model !== 'string' || !body.model.trim() || body.model.length > 200) throw new ApiError('INVALID_REQUEST', 'Pick a model.');
      const model = body.model.trim();
      if (model !== row.model) {
        try {
          models ??= chatModels(await (await this.connections.resolve(user.id, row.id)).ai.listModels(AbortSignal.timeout(20_000)), row.provider);
        } catch (e) {
          throw aiError(e);
        }
        if (!models.includes(model)) throw new ApiError('INVALID_REQUEST', `${model} is not among the models this connection can use.`);
      }
      patch.model = model;
    }
    const makeDefault = body.isDefault === true;
    const next = await this.dataSource.transaction(async (m) => {
      if (makeDefault) await m.update(AiConnectionEntity, { userId: user.id, isDefault: 1 }, { isDefault: 0 });
      if (makeDefault) patch.isDefault = 1;
      if (Object.keys(patch).length) await m.update(AiConnectionEntity, { id: row.id }, patch);
      return m.findOneByOrFail(AiConnectionEntity, { id: row.id });
    });
    return { connection: this.connections.view(next) };
  }
}
