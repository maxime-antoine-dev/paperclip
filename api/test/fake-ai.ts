// Fake AI providers for the tests: OpenAI's chat completions (also what OpenRouter and
// Ollama speak) and Anthropic's messages, streaming or not, on one local HTTP server. Each
// test queues the replies it wants and reads back the requests the API sent.

import http from 'node:http';
import type { AddressInfo } from 'node:net';
import { afterAll } from 'vitest';

export type Reply = { text?: string; tools?: { name: string; input: unknown }[]; json?: unknown };
export type Seen = { path: string; headers: http.IncomingHttpHeaders; body: any };

const KEYS = { openai: 'sk-good-openai-key', anthropic: 'sk-ant-good-anthropic-key' };

export async function startFakeAi() {
  const queue: Reply[] = [];
  const seen: Seen[] = [];
  const models = { openai: ['gpt-test', 'text-embedding-test'], anthropic: ['claude-haiku-5-5', 'claude-opus-5-5'] };

  const server = http.createServer((req, res) => {
    let raw = '';
    req.on('data', (c: Buffer) => { raw += c.toString(); });
    req.on('end', () => {
      const path = (req.url ?? '').split('?')[0];
      const body = raw ? JSON.parse(raw) : null;
      seen.push({ path, headers: req.headers, body });
      // Anthropic's SDK sends the key as a bearer token (or x-api-key), and always a version.
      const anthropic = req.headers['anthropic-version'] !== undefined;
      const bearer = req.headers.authorization;
      const authorized = anthropic
        ? req.headers['x-api-key'] === KEYS.anthropic || bearer === `Bearer ${KEYS.anthropic}`
        : bearer === `Bearer ${KEYS.openai}` || bearer === 'Bearer ollama';
      if (!authorized) {
        res.writeHead(401, { 'content-type': 'application/json' });
        res.end(JSON.stringify(anthropic ? { type: 'error', error: { type: 'authentication_error', message: 'invalid x-api-key' } } : { error: { message: 'Incorrect API key', type: 'invalid_request_error', code: 'invalid_api_key' } }));
        return;
      }
      if (path === '/v1/models') {
        res.writeHead(200, { 'content-type': 'application/json' });
        res.end(JSON.stringify(anthropic
          ? { data: models.anthropic.map((id) => ({ id, type: 'model', display_name: id, created_at: '2026-01-01T00:00:00Z' })), has_more: false, first_id: null, last_id: null }
          : { object: 'list', data: models.openai.map((id, i) => ({ id, object: 'model', created: 1000 - i, owned_by: 'test' })) }));
        return;
      }
      const reply = queue.shift() ?? { text: 'No reply was queued.' };
      if (path === '/v1/chat/completions') openai(res, body, reply);
      else if (path === '/v1/messages') claude(res, body, reply);
      else { res.writeHead(404); res.end(); }
    });
  });
  await new Promise<void>((ok) => server.listen(0, '127.0.0.1', ok));
  afterAll(() => new Promise<void>((ok) => server.close(() => ok())));
  const url = `http://127.0.0.1:${(server.address() as AddressInfo).port}`;
  return {
    url,
    keys: KEYS,
    queue: (...r: Reply[]) => { queue.push(...r); },
    seen,
    /** The requests that asked for an answer (not the model lists). */
    asked: () => seen.filter((s) => s.path !== '/v1/models'),
  };
}

function sse(res: http.ServerResponse, events: { event?: string; data: unknown }[]) {
  res.writeHead(200, { 'content-type': 'text/event-stream' });
  for (const e of events) res.write(`${e.event ? `event: ${e.event}\n` : ''}data: ${typeof e.data === 'string' ? e.data : JSON.stringify(e.data)}\n\n`);
  res.end();
}

function openai(res: http.ServerResponse, body: any, r: Reply) {
  const content = r.json !== undefined ? JSON.stringify(r.json) : r.text ?? '';
  if (!body.stream) {
    res.writeHead(200, { 'content-type': 'application/json' });
    res.end(JSON.stringify({ id: 'c1', object: 'chat.completion', created: 0, model: body.model, choices: [{ index: 0, message: { role: 'assistant', content }, finish_reason: 'stop' }], usage: { prompt_tokens: 5, completion_tokens: 5, total_tokens: 10 } }));
    return;
  }
  const chunk = (delta: unknown, finish: string | null = null) => ({ data: { id: 'c1', object: 'chat.completion.chunk', created: 0, model: body.model, choices: [{ index: 0, delta, finish_reason: finish }] } });
  const events: { data: unknown }[] = [chunk({ role: 'assistant', content: '' })];
  if (content) for (const part of content.match(/.{1,12}/gs) ?? []) events.push(chunk({ content: part }));
  (r.tools ?? []).forEach((t, i) => events.push(chunk({ tool_calls: [{ index: i, id: `call_${i}`, type: 'function', function: { name: t.name, arguments: JSON.stringify(t.input) } }] })));
  events.push(chunk({}, r.tools?.length ? 'tool_calls' : 'stop'));
  events.push({ data: { id: 'c1', object: 'chat.completion.chunk', created: 0, model: body.model, choices: [], usage: { prompt_tokens: 5, completion_tokens: 5, total_tokens: 10 } } });
  events.push({ data: '[DONE]' });
  sse(res, events);
}

function claude(res: http.ServerResponse, body: any, r: Reply) {
  const text = r.json !== undefined ? JSON.stringify(r.json) : r.text ?? '';
  const stop = r.tools?.length ? 'tool_use' : 'end_turn';
  const blocks = [
    ...(text ? [{ type: 'text', text }] : []),
    ...(r.tools ?? []).map((t, i) => ({ type: 'tool_use', id: `toolu_${i}`, name: t.name, input: t.input })),
  ];
  const message = { id: 'msg_1', type: 'message', role: 'assistant', model: body.model, content: blocks, stop_reason: stop, stop_sequence: null, usage: { input_tokens: 5, output_tokens: 5 } };
  if (!body.stream) {
    res.writeHead(200, { 'content-type': 'application/json' });
    res.end(JSON.stringify(message));
    return;
  }
  const events: { event: string; data: unknown }[] = [
    { event: 'message_start', data: { type: 'message_start', message: { ...message, content: [], stop_reason: null, usage: { input_tokens: 5, output_tokens: 1 } } } },
  ];
  blocks.forEach((b, index) => {
    if (b.type === 'text') {
      events.push({ event: 'content_block_start', data: { type: 'content_block_start', index, content_block: { type: 'text', text: '' } } });
      for (const part of (b as { text: string }).text.match(/.{1,12}/gs) ?? []) events.push({ event: 'content_block_delta', data: { type: 'content_block_delta', index, delta: { type: 'text_delta', text: part } } });
    } else {
      const t = b as { id: string; name: string; input: unknown };
      events.push({ event: 'content_block_start', data: { type: 'content_block_start', index, content_block: { type: 'tool_use', id: t.id, name: t.name, input: {} } } });
      events.push({ event: 'content_block_delta', data: { type: 'content_block_delta', index, delta: { type: 'input_json_delta', partial_json: JSON.stringify(t.input) } } });
    }
    events.push({ event: 'content_block_stop', data: { type: 'content_block_stop', index } });
  });
  events.push({ event: 'message_delta', data: { type: 'message_delta', delta: { stop_reason: stop, stop_sequence: null }, usage: { output_tokens: 5 } } });
  events.push({ event: 'message_stop', data: { type: 'message_stop' } });
  sse(res, events);
}

/** Reads a chat answer streamed as Server-Sent Events into its events. */
export async function readEvents(res: Response): Promise<{ type: string; [k: string]: any }[]> {
  const text = await res.text();
  return text.split('\n\n').map((f) => f.split('\n').find((l) => l.startsWith('data: '))).filter(Boolean).map((l) => JSON.parse(l!.slice(6)));
}
