import { randomBytes } from 'node:crypto';
import { Inject, Injectable } from '@nestjs/common';
import { DataSource } from 'typeorm';
import { AI_PROVIDER_LABEL, aiActor, type AiProviderId } from '@paperclip/core/ai';
import type { Actor } from '@paperclip/core/model';
import { ApiError } from '../common/api-error';
import { nowIso } from '../common/ids';
import { CONFIG, type Config } from '../config/config';
import { AiConnectionEntity } from './entities/ai-connection.entity';
import { AnthropicProvider } from './providers/anthropic.provider';
import { OpenAiCompatibleProvider } from './providers/openai-compatible.provider';
import { ProviderError, type AiProvider } from './providers/provider';
import type { AiConnectionView } from './connection-view';
import { SecretBox } from './secret-box.service';

export type { AiConnectionView };

export type ResolvedAi = { row: AiConnectionEntity; ai: AiProvider; actor: Actor };

/** Turns provider failures, and a provider that took too long, into the API's errors. */
export function aiError(e: unknown): unknown {
  if (e instanceof ProviderError) return new ApiError(e.code, e.message);
  if (e instanceof Error && /abort|timeout/i.test(`${e.name} ${e.constructor.name}`)) {
    return new ApiError('AI_UNAVAILABLE', 'The AI did not answer in time. Try again.');
  }
  return e;
}

export const newConnectionId = () => `aic_${randomBytes(9).toString('base64url')}`;

/** The AI connections of an account, and the provider each one opens (lot 3). */
@Injectable()
export class AiConnectionsService {
  constructor(
    @Inject(CONFIG) private readonly config: Config,
    private readonly secrets: SecretBox,
    private readonly dataSource: DataSource,
  ) {}

  get ollamaOffered(): boolean {
    return this.config.ollamaUrl !== null;
  }

  /** A provider for a key that is not saved yet (to check it) or for a saved one. */
  provider(provider: AiProviderId, key: string, model: string): AiProvider {
    const urls = this.config.aiBaseUrls;
    switch (provider) {
      case 'anthropic':
        return new AnthropicProvider(key, model, urls.anthropic);
      case 'openai':
        return new OpenAiCompatibleProvider('OpenAI', key, model, urls.openai ?? undefined);
      case 'openrouter':
        return new OpenAiCompatibleProvider('OpenRouter', key, model, urls.openrouter ?? 'https://openrouter.ai/api/v1');
      case 'ollama':
        if (!this.config.ollamaUrl) throw new ApiError('AI_UNAVAILABLE', 'This server does not offer Ollama.');
        return new OpenAiCompatibleProvider('Ollama', 'ollama', model, `${this.config.ollamaUrl}/v1`);
    }
  }

  sealKey(id: string, userId: string, key: string): string {
    return this.secrets.seal(key, `${userId}/${id}`);
  }

  private key(row: AiConnectionEntity): string | null {
    if (row.provider === 'ollama') return '';
    return this.secrets.open(row.keySealed, `${row.userId}/${row.id}`);
  }

  view(row: AiConnectionEntity): AiConnectionView {
    const usable = row.provider === 'ollama' ? this.ollamaOffered : this.key(row) !== null;
    return {
      id: row.id, provider: row.provider, label: AI_PROVIDER_LABEL[row.provider], model: row.model, keyHint: row.keyHint,
      isDefault: Boolean(row.isDefault), usable, createdAt: row.createdAt, lastUsedAt: row.lastUsedAt,
    };
  }

  /**
   * The connection to use: the one asked for, else the default. Fails with a sentence the
   * person can act on when there is none, or when it cannot be used any more.
   */
  async resolve(userId: string, connectionId?: string | null): Promise<ResolvedAi> {
    const repo = this.dataSource.getRepository(AiConnectionEntity);
    const row = connectionId
      ? await repo.findOneBy({ id: connectionId, userId })
      : (await repo.findOneBy({ userId, isDefault: 1 })) ?? (await repo.findOne({ where: { userId }, order: { createdAt: 'ASC' } }));
    if (!row) {
      throw new ApiError('AI_NOT_CONNECTED', connectionId ? 'That AI connection no longer exists.' : 'Connect an AI first: Settings, AI.');
    }
    const key = this.key(row);
    if (key === null) {
      throw new ApiError('AI_KEY_UNREADABLE', `The saved ${AI_PROVIDER_LABEL[row.provider]} key can no longer be read on this server. Enter it again in Settings.`);
    }
    return { row, ai: this.provider(row.provider, key, row.model), actor: aiActor(row.provider, row.model) };
  }

  /** Records that a connection was used; never fails the request it follows. */
  async touch(id: string): Promise<void> {
    await this.dataSource.transaction((m) => m.update(AiConnectionEntity, { id }, { lastUsedAt: nowIso() })).catch(() => undefined);
  }
}
