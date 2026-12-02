import type { AiProviderId } from '@paperclip/core/ai';

/** A connection as the browser sees it: never the key. */
export type AiConnectionView = {
  id: string;
  provider: AiProviderId;
  label: string;
  model: string;
  keyHint: string;
  isDefault: boolean;
  /** False when the server can no longer use it: its key cannot be opened, or Ollama is gone. */
  usable: boolean;
  createdAt: string;
  lastUsedAt: string | null;
};
