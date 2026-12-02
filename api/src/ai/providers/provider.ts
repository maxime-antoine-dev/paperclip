// What paperclip needs from an AI provider, whichever it is: the models a key can use, a
// chat answer that may call paperclip's tools and streams its text, and a JSON answer.

export type ChatTurn = { role: 'user' | 'assistant'; text: string };

/** A tool paperclip offers the AI. `schema` is a JSON Schema object for its input. */
export type ToolSpec = { name: string; description: string; schema: Record<string, unknown> };

export type ToolOutcome = { content: string; isError?: boolean };

export type ChatRun = {
  system: string;
  /** The conversation so far, ending with the new question. Text only. */
  turns: ChatTurn[];
  tools: ToolSpec[];
  signal: AbortSignal;
  onText: (delta: string) => void;
  /** Runs one tool call. Inputs come from the model: the runner validates them. */
  runTool: (name: string, input: unknown) => Promise<ToolOutcome>;
};

/** `refused`: the provider declined. `limit`: the answer hit its length. `steps`: too many tool rounds. */
export type ChatStop = 'done' | 'refused' | 'limit' | 'steps';

export type ChatResult = { text: string; stop: ChatStop; usage: { input: number; output: number } };

export type JsonRequest = { system: string; prompt: string; signal: AbortSignal; maxTokens?: number };

export interface AiProvider {
  /** Model ids, newest first when the provider says. Fails when the key is refused. */
  listModels(signal?: AbortSignal): Promise<string[]>;
  chat(run: ChatRun): Promise<ChatResult>;
  /**
   * An answer expected to be JSON (the caller parses it forgivingly). `maxTokens` caps its
   * length where the provider needs a cap (4000 when not given).
   */
  json(req: JsonRequest): Promise<string>;
}

/** At most this many tool rounds in one answer. */
export const MAX_STEPS = 8;

/** Why a provider call failed, in words a person can act on. */
export class ProviderError extends Error {
  constructor(
    readonly code: 'AI_KEY_REFUSED' | 'AI_UNAVAILABLE' | 'AI_RATE_LIMITED' | 'AI_BAD_REQUEST',
    message: string,
  ) {
    super(message);
  }
}
