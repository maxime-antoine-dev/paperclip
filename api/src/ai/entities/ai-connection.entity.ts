import { Column, Entity, PrimaryColumn } from 'typeorm';
import type { AiProviderId } from '@paperclip/core/ai';

/**
 * A way to reach an AI on someone's own access (lot 3): an API key for a provider, or Ollama
 * on the server (no key). The key is sealed by `SecretBox` and never leaves the server;
 * `keyHint` (its last four characters) is all the browser ever sees.
 */
@Entity({ name: 'ai_connection' })
export class AiConnectionEntity {
  @PrimaryColumn('text')
  id!: string;

  @Column('text', { name: 'user_id' })
  userId!: string;

  @Column('text')
  provider!: AiProviderId;

  @Column('text')
  model!: string;

  /** The sealed key, or '' for Ollama. */
  @Column('text', { name: 'key_sealed', default: '' })
  keySealed!: string;

  @Column('text', { name: 'key_hint', default: '' })
  keyHint!: string;

  @Column('integer', { name: 'is_default', default: 0 })
  isDefault!: number;

  @Column('text', { name: 'created_at' })
  createdAt!: string;

  @Column('text', { name: 'last_used_at', nullable: true })
  lastUsedAt!: string | null;
}
