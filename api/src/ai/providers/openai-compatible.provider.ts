import OpenAI from 'openai';
import { MAX_STEPS, ProviderError, type AiProvider, type ChatResult, type ChatRun } from './provider';

type Call = { id: string; name: string; args: string };

/**
 * OpenAI, OpenRouter and Ollama, which all speak OpenAI's chat completions: OpenAI's SDK
 * with another address. `label` names the provider in error messages.
 */
export class OpenAiCompatibleProvider implements AiProvider {
  private readonly client: OpenAI;

  constructor(
    private readonly label: string,
    apiKey: string,
    private readonly model: string,
    baseURL: string | undefined,
  ) {
    this.client = new OpenAI({ apiKey, baseURL, maxRetries: 2, organization: null, project: null, adminAPIKey: null });
  }

  private error(e: unknown): unknown {
    if (e instanceof OpenAI.APIUserAbortError || e instanceof ProviderError) return e;
    if (e instanceof OpenAI.AuthenticationError || e instanceof OpenAI.PermissionDeniedError) {
      return new ProviderError('AI_KEY_REFUSED', `${this.label} refused this API key.`);
    }
    if (e instanceof OpenAI.NotFoundError) return new ProviderError('AI_BAD_REQUEST', `${this.label} does not offer this model.`);
    if (e instanceof OpenAI.RateLimitError) return new ProviderError('AI_RATE_LIMITED', `${this.label} says this key is over its rate or spending limit. Try again later.`);
    if (e instanceof OpenAI.BadRequestError) return new ProviderError('AI_BAD_REQUEST', `${this.label} refused the request: ${e.message}`);
    if (e instanceof OpenAI.APIConnectionError || e instanceof OpenAI.InternalServerError) {
      return new ProviderError('AI_UNAVAILABLE', `${this.label} could not be reached. Try again in a moment.`);
    }
    if (e instanceof OpenAI.APIError) return new ProviderError('AI_UNAVAILABLE', `${this.label} answered with an error: ${e.message}`);
    return e;
  }

  async listModels(signal?: AbortSignal): Promise<string[]> {
    try {
      const models: { id: string; created: number }[] = [];
      for await (const m of this.client.models.list({ signal })) models.push({ id: m.id, created: m.created ?? 0 });
      return models.sort((a, b) => b.created - a.created || (a.id < b.id ? -1 : a.id > b.id ? 1 : 0)).map((m) => m.id);
    } catch (e) {
      throw this.error(e);
    }
  }

  async chat(run: ChatRun): Promise<ChatResult> {
    const messages: OpenAI.Chat.ChatCompletionMessageParam[] = [
      { role: 'system', content: run.system },
      ...run.turns.map((t): OpenAI.Chat.ChatCompletionMessageParam => ({ role: t.role, content: t.text })),
    ];
    const tools: OpenAI.Chat.ChatCompletionTool[] = run.tools.map((t) => ({
      type: 'function',
      function: { name: t.name, description: t.description, parameters: t.schema },
    }));
    const usage = { input: 0, output: 0 };
    const parts: string[] = [];
    for (let step = 0; step < MAX_STEPS; step++) {
      let text = '';
      const calls: Call[] = [];
      let finish: string | null = null;
      try {
        const stream = await this.client.chat.completions.create(
          { model: this.model, messages, tools, stream: true, stream_options: { include_usage: true } },
          { signal: run.signal },
        );
        for await (const chunk of stream) {
          if (chunk.usage) {
            usage.input += chunk.usage.prompt_tokens;
            usage.output += chunk.usage.completion_tokens;
          }
          const choice = chunk.choices[0];
          if (!choice) continue;
          const delta = choice.delta;
          if (delta?.content) {
            if (!text && parts.length) run.onText('\n\n');
            text += delta.content;
            run.onText(delta.content);
          }
          for (const tc of delta?.tool_calls ?? []) {
            const c = (calls[tc.index] ??= { id: '', name: '', args: '' });
            if (tc.id) c.id = tc.id;
            if (tc.function?.name) c.name += tc.function.name;
            if (tc.function?.arguments) c.args += tc.function.arguments;
          }
          if (choice.finish_reason) finish = choice.finish_reason;
        }
      } catch (e) {
        throw this.error(e);
      }
      if (text.trim()) parts.push(text.trim());
      const made = calls.filter(Boolean);
      if (finish === 'content_filter') return { text: parts.join('\n\n'), stop: 'refused', usage };
      if (finish === 'length') return { text: parts.join('\n\n'), stop: 'limit', usage };
      if (!made.length) return { text: parts.join('\n\n'), stop: 'done', usage };
      made.forEach((c, i) => { if (!c.id) c.id = `call_${step}_${i}`; });
      messages.push({
        role: 'assistant',
        content: text || null,
        tool_calls: made.map((c) => ({ id: c.id, type: 'function', function: { name: c.name, arguments: c.args || '{}' } })),
      });
      for (const c of made) {
        let input: unknown;
        try {
          input = JSON.parse(c.args || '{}');
        } catch {
          messages.push({ role: 'tool', tool_call_id: c.id, content: 'Error: the arguments were not valid JSON. Send the call again.' });
          continue;
        }
        const out = await run.runTool(c.name, input);
        messages.push({ role: 'tool', tool_call_id: c.id, content: out.isError ? `Error: ${out.content}` : out.content });
      }
    }
    return { text: parts.join('\n\n'), stop: 'steps', usage };
  }

  async json(req: { system: string; prompt: string; signal: AbortSignal }): Promise<string> {
    const messages: OpenAI.Chat.ChatCompletionMessageParam[] = [
      { role: 'system', content: req.system },
      { role: 'user', content: req.prompt },
    ];
    try {
      const r = await this.client.chat.completions.create(
        { model: this.model, messages, response_format: { type: 'json_object' } },
        { signal: req.signal },
      ).catch((e: unknown) => {
        // Some models behind OpenRouter take no response_format: ask again without it.
        if (e instanceof OpenAI.BadRequestError) return this.client.chat.completions.create({ model: this.model, messages }, { signal: req.signal });
        throw e;
      });
      return r.choices[0]?.message.content ?? '';
    } catch (e) {
      throw this.error(e);
    }
  }
}
