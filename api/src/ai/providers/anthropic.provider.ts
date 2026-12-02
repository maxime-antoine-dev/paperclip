import Anthropic from '@anthropic-ai/sdk';
import { MAX_STEPS, ProviderError, type AiProvider, type ChatResult, type ChatRun } from './provider';

/**
 * Models that take Anthropic's server-side fallback: a request one of them declines is run
 * again on a model chosen by the kind of refusal, in the same call.
 */
const FALLBACK_MODELS = new Set(['claude-fable-5-2', 'claude-fable-5-1', 'claude-opus-5-5', 'claude-opus-5', 'claude-sonnet-5-5']);

const MAX_TOKENS = 16_000;

function providerError(e: unknown): unknown {
  if (e instanceof Anthropic.APIUserAbortError) return e;
  if (e instanceof Anthropic.AuthenticationError || e instanceof Anthropic.PermissionDeniedError) {
    return new ProviderError('AI_KEY_REFUSED', 'Anthropic refused this API key.');
  }
  if (e instanceof Anthropic.NotFoundError) return new ProviderError('AI_BAD_REQUEST', 'Anthropic does not offer this model to this key.');
  if (e instanceof Anthropic.RateLimitError) return new ProviderError('AI_RATE_LIMITED', 'Anthropic says this key is over its rate or spending limit. Try again later.');
  if (e instanceof Anthropic.BadRequestError) return new ProviderError('AI_BAD_REQUEST', `Anthropic refused the request: ${e.message}`);
  if (e instanceof Anthropic.APIConnectionError || e instanceof Anthropic.InternalServerError) {
    return new ProviderError('AI_UNAVAILABLE', 'Anthropic could not be reached. Try again in a moment.');
  }
  if (e instanceof Anthropic.APIError) return new ProviderError('AI_UNAVAILABLE', `Anthropic answered with an error: ${e.message}`);
  return e;
}

/** Claude, through Anthropic's SDK, on the person's own key. */
export class AnthropicProvider implements AiProvider {
  private readonly client: Anthropic;

  constructor(apiKey: string, private readonly model: string, baseURL: string | null) {
    // An explicit key (and no token): the SDK then reads no credential from the server's
    // environment, so a request never runs on the operator's access.
    this.client = new Anthropic({ apiKey, authToken: null, baseURL: baseURL ?? undefined, maxRetries: 2 });
  }

  private fallback() {
    return FALLBACK_MODELS.has(this.model)
      ? { betas: ['server-side-fallback-2026-07-01'] as Anthropic.Beta.AnthropicBeta[], fallbacks: 'default' as const }
      : {};
  }

  async listModels(signal?: AbortSignal): Promise<string[]> {
    try {
      const ids: string[] = [];
      for await (const m of this.client.models.list({ limit: 100 }, { signal })) ids.push(m.id);
      return ids;
    } catch (e) {
      throw providerError(e);
    }
  }

  async chat(run: ChatRun): Promise<ChatResult> {
    const messages: Anthropic.Beta.BetaMessageParam[] = run.turns.map((t) => ({ role: t.role, content: t.text }));
    const tools: Anthropic.Beta.BetaTool[] = run.tools.map((t) => ({
      name: t.name,
      description: t.description,
      input_schema: t.schema as Anthropic.Beta.BetaTool.InputSchema,
      // Proposals can be long: their input streams as it is written, and is checked here.
      eager_input_streaming: true,
    }));
    const usage = { input: 0, output: 0 };
    const parts: string[] = [];
    let retries = 0;
    for (let step = 0; step < MAX_STEPS; step++) {
      let started = false;
      let shown = false;
      const stream = this.client.beta.messages.stream(
        { model: this.model, max_tokens: MAX_TOKENS, system: run.system, messages, tools, ...this.fallback() },
        { signal: run.signal },
      );
      stream.on('text', (delta) => {
        if (!started && parts.length) run.onText('\n\n');
        started = true;
        shown = true;
        run.onText(delta);
      });
      let message: Anthropic.Beta.BetaMessage;
      try {
        message = await stream.finalMessage();
        retries = 0;
      } catch (e) {
        // A tool input that could not be parsed is worth another try, as long as none of this
        // step's text was shown (it would show twice). An error from the API is not: the SDK
        // already retried what it could.
        if (e instanceof Anthropic.APIError || shown || run.signal.aborted || retries++ >= 2) throw providerError(e);
        step -= 1;
        continue;
      }
      usage.input += message.usage.input_tokens;
      usage.output += message.usage.output_tokens;
      const text = message.content.flatMap((b) => (b.type === 'text' ? [b.text] : [])).join('');
      if (text.trim()) parts.push(text.trim());
      if (message.stop_reason === 'refusal') return { text: parts.join('\n\n'), stop: 'refused', usage };
      if (message.stop_reason === 'max_tokens') return { text: parts.join('\n\n'), stop: 'limit', usage };
      if (message.stop_reason === 'pause_turn') {
        messages.push({ role: 'assistant', content: message.content });
        continue;
      }
      const calls = message.content.filter((b): b is Anthropic.Beta.BetaToolUseBlock => b.type === 'tool_use');
      if (message.stop_reason !== 'tool_use' || !calls.length) return { text: parts.join('\n\n'), stop: 'done', usage };
      // The turn goes back exactly as it came, reasoning included: this conversation only grows.
      messages.push({ role: 'assistant', content: message.content });
      const results: Anthropic.Beta.BetaToolResultBlockParam[] = [];
      for (const call of calls) {
        const out = await run.runTool(call.name, call.input);
        results.push({ type: 'tool_result', tool_use_id: call.id, content: out.content, ...(out.isError ? { is_error: true } : {}) });
      }
      messages.push({ role: 'user', content: results });
    }
    return { text: parts.join('\n\n'), stop: 'steps', usage };
  }

  async json(req: { system: string; prompt: string; signal: AbortSignal }): Promise<string> {
    try {
      const message = await this.client.beta.messages.create(
        { model: this.model, max_tokens: 4000, system: req.system, messages: [{ role: 'user', content: req.prompt }], ...this.fallback() },
        { signal: req.signal },
      );
      if (message.stop_reason === 'refusal') throw new ProviderError('AI_BAD_REQUEST', 'The AI declined to answer this one.');
      return message.content.flatMap((b) => (b.type === 'text' ? [b.text] : [])).join('');
    } catch (e) {
      throw providerError(e);
    }
  }
}
