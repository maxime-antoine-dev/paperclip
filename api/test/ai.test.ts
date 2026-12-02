// End-to-end tests of AI (lot 3) against fake providers: connections and their sealed keys,
// formatting a source, chart help (lot 8), the chat in a project, its proposals, and who changes are credited to.

import { beforeAll, describe, expect, it } from 'vitest';
import { readEvents, startFakeAi } from './fake-ai';
import { APP, setup } from './harness';

describe('AI', () => {
  let t: Awaited<ReturnType<typeof setup>>;
  let ai: Awaited<ReturnType<typeof startFakeAi>>;
  let ann = '';
  let bob = '';
  let pid = '';
  let openaiId = '';

  const chat = (cookie: string, text: string) => t.request(`/api/projects/${pid}/chat`, {
    method: 'POST', headers: { origin: APP, 'content-type': 'application/json', cookie }, body: JSON.stringify({ text }),
  });

  beforeAll(async () => {
    ai = await startFakeAi();
    t = await setup({ OPENAI_BASE_URL: `${ai.url}/v1`, ANTHROPIC_BASE_URL: ai.url, OLLAMA_URL: ai.url });
    ann = (await t.signUp('ann@example.com', 'Ann')).cookie;
    bob = (await t.signUp('bob@example.com', 'Bob')).cookie;
    pid = (await t.call('POST', '/api/projects', { cookie: ann, body: { title: 'Attention', template: 'article' } })).json.project.id;
  });

  it('connects a provider only with a key it accepts, and keeps the key sealed', async () => {
    const bad = await t.call('POST', '/api/ai/connections', { cookie: ann, body: { provider: 'openai', key: 'sk-not-a-good-key' } });
    expect(bad.status).toBe(422);
    expect(bad.json.code).toBe('AI_KEY_REFUSED');
    expect((await t.call('POST', '/api/ai/connections', { cookie: ann, body: { provider: 'openai', key: 'has spaces in it' } })).status).toBe(400);

    const ok = await t.call('POST', '/api/ai/connections', { cookie: ann, body: { provider: 'openai', key: ai.keys.openai } });
    expect(ok.status).toBe(201);
    expect(ok.json.models).toEqual(['gpt-test']);
    expect(ok.json.connection).toMatchObject({ provider: 'openai', model: 'gpt-test', keyHint: '-key', isDefault: true, usable: true });
    openaiId = ok.json.connection.id;
    expect(JSON.stringify(ok.json)).not.toContain(ai.keys.openai);
    const sealed = t.sql('select key_sealed from ai_connection where id = ?', openaiId) as string;
    expect(sealed).toMatch(/^v1\./);
    expect(sealed).not.toContain('good-openai');

    const list = await t.call('GET', '/api/ai/connections', { cookie: ann });
    expect(list.json).toMatchObject({ ollama: true, connections: [{ id: openaiId }] });
    expect((await t.call('GET', '/api/ai/connections', { cookie: bob })).json.connections).toEqual([]);
    expect((await t.call('PATCH', `/api/ai/connections/${openaiId}`, { cookie: bob, body: { model: 'x' } })).status).toBe(404);
  });

  it('offers the Ollama of the server, without a key', async () => {
    const models = await t.call('GET', '/api/ai/ollama/models', { cookie: bob });
    expect(models.json.models).toEqual(['gpt-test']);
    const r = await t.call('POST', '/api/ai/connections', { cookie: bob, body: { provider: 'ollama', model: 'gpt-test' } });
    expect(r.status).toBe(201);
    expect(r.json.connection).toMatchObject({ provider: 'ollama', keyHint: '', model: 'gpt-test' });
    expect(ai.seen.at(-1)?.headers.authorization).toBe('Bearer ollama');
  });

  it('formats a pasted reference into citation fields, and saves nothing', async () => {
    ai.queue({ json: { kind: 'book', title: 'Thinking, Fast and Slow', authors: ['Kahneman, Daniel'], year: 2011, publisher: 'FSG', doi: '', check: '' } });
    const r = await t.call('POST', '/api/ai/format-source', { cookie: ann, body: { text: 'Kahneman, D. (2011). Thinking, Fast and Slow. FSG.' } });
    expect(r.status).toBe(200);
    expect(r.json.fields).toMatchObject({ kind: 'book', title: 'Thinking, Fast and Slow', authors: ['Kahneman, Daniel'], year: 2011 });
    expect(r.json.model).toBe('gpt-test');
    const asked = ai.asked().at(-1)!;
    expect(asked.body.messages.at(-1).content).toContain('Thinking, Fast and Slow');
    expect((await t.call('GET', '/api/sources', { cookie: ann })).json.sources).toEqual([]);
    expect((await t.call('POST', '/api/ai/format-source', { cookie: ann, body: {} })).status).toBe(400);
  });

  it('proposes charts from a summary of the data, keeping only charts that read', async () => {
    const summary = {
      rows: 3,
      columns: [{ name: 'year', type: 'number', empty: 0, distinct: 3, min: 2020, max: 2022, examples: [2020, 2021, 2022] },
        { name: 'rate', type: 'number', empty: 0, distinct: 3, min: 1.2, max: 1.9, examples: [1.2, 1.5, 1.9] }],
      sample: [[2020, 1.2], [2021, 1.5], [2022, 1.9]],
    };
    ai.queue({ json: { charts: [
      { chart: { kind: 'line', x: 'year', y: ['rate'], title: 'The rate rises' }, reason: 'A change over time.' },
      { chart: { kind: 'pie3d', x: 'year' }, reason: 'Not a kind.' },
    ] } });
    const r = await t.call('POST', '/api/ai/chart', { cookie: ann, body: { mode: 'suggest', summary } });
    expect(r.status).toBe(200);
    expect(r.json.charts).toHaveLength(1);
    expect(r.json.charts[0]).toMatchObject({ chart: { v: 1, kind: 'line', x: 'year', y: ['rate'], title: 'The rate rises' }, reason: 'A change over time.' });
    const asked = ai.asked().at(-1)!.body.messages.at(-1).content as string;
    expect(asked).toContain('"rate" (number)');
    expect(asked).toContain('2021 | 1.5');

    const chart = { ...r.json.charts[0].chart, read: { delimiter: ';' } };
    ai.queue({ json: { chart: { ...chart, kind: 'bar', read: { delimiter: ',' } }, reason: 'Bars, as asked.' } });
    const changed = await t.call('POST', '/api/ai/chart', { cookie: ann, body: { mode: 'change', summary, chart, ask: 'Make it bars' } });
    expect(changed.json.charts[0].chart).toMatchObject({ kind: 'bar', read: { delimiter: ';' } });
    expect(ai.asked().at(-1)!.body.messages.at(-1).content).toContain('Make it bars');

    ai.queue({ json: { charts: [{ chart: { kind: 'nope' } }] } });
    const none = await t.call('POST', '/api/ai/chart', { cookie: ann, body: { mode: 'suggest', summary } });
    expect(none.status).toBe(502);
    expect(none.json.code).toBe('AI_BAD_REQUEST');
    expect((await t.call('POST', '/api/ai/chart', { cookie: ann, body: { mode: 'change', summary, chart } })).status).toBe(400);
    expect((await t.call('POST', '/api/ai/chart', { cookie: ann, body: { mode: 'suggest', summary: { rows: 1 } } })).status).toBe(400);
  });

  it('answers about a board, streams its proposal, and applies it only once accepted, credited to the AI', async () => {
    ai.queue(
      { tools: [{ name: 'propose_changes', input: { summary: 'Add a topic on limits', changes: [{ op: 'addTopic', topic: { id: 't-limits', title: 'Limits' } }] } }] },
      { text: 'I proposed a topic on the limits of the argument.' },
    );
    const res = await chat(ann, 'What is missing?');
    expect(res.status).toBe(200);
    expect(res.headers.get('content-type')).toMatch(/text\/event-stream/);
    const events = await readEvents(res);
    expect(events.map((e) => e.type)).toEqual(expect.arrayContaining(['start', 'proposal', 'text', 'done']));
    expect(events.at(-1)).toMatchObject({ type: 'done', answer: { role: 'assistant', text: 'I proposed a topic on the limits of the argument.', stop: null } });
    const proposal = events.find((e) => e.type === 'proposal')!.proposal;
    expect(proposal).toMatchObject({ status: 'pending', lines: ['Add the topic “Limits”'], actor: { kind: 'ai', id: 'ai:openai:gpt-test' } });

    // The AI saw the board, and was offered changes because Ann can edit it.
    const first = ai.asked().at(-2)!;
    expect(first.body.messages[0].content).toContain('## Topic hook: The hook');
    expect(first.body.tools.map((x: any) => x.function.name)).toEqual(['read_capsules', 'search_library', 'propose_changes']);
    expect(first.headers.authorization).toBe(`Bearer ${ai.keys.openai}`);

    let board = (await t.call('GET', `/api/projects/${pid}`, { cookie: ann })).json.board;
    expect(board.topics.map((x: any) => x.id)).not.toContain('t-limits');
    const saved = await t.call('GET', `/api/projects/${pid}/chat`, { cookie: ann });
    expect(saved.json.messages.map((m: any) => m.role)).toEqual(['user', 'assistant']);
    expect(saved.json.proposals).toHaveLength(1);
    expect((await t.call('GET', `/api/projects/${pid}/chat`, { cookie: bob })).status).toBe(404);

    const accepted = await t.call('POST', `/api/projects/${pid}/chat/proposals/${proposal.id}`, { cookie: ann, body: { accept: true } });
    expect(accepted.status).toBe(200);
    expect(accepted.json.proposal).toMatchObject({ status: 'accepted', problems: [] });
    board = (await t.call('GET', `/api/projects/${pid}`, { cookie: ann })).json.board;
    expect(board.topics.map((x: any) => x.id)).toContain('t-limits');
    const logged = JSON.parse(t.sql('select actor from op_log where project_id = ? order by version desc limit 1', pid) as string);
    expect(logged).toMatchObject({ kind: 'ai', id: 'ai:openai:gpt-test' });
    expect(t.sql('select user_id from op_log where project_id = ? order by version desc limit 1', pid)).toBeTruthy();

    const again = await t.call('POST', `/api/projects/${pid}/chat/proposals/${proposal.id}`, { cookie: ann, body: { accept: false } });
    expect(again.status).toBe(409);
    expect(again.json.code).toBe('PROPOSAL_CLOSED');
    expect((await t.call('POST', `/api/projects/${pid}/chat/proposals/${proposal.id}`, { cookie: ann, body: { accept: 'yes' } })).status).toBe(400);
  });

  it('turns a change the board cannot take into a problem the AI reads, not a proposal', async () => {
    ai.queue(
      { tools: [{ name: 'propose_changes', input: { summary: 'Move it', changes: [{ op: 'moveCapsule', id: 'c-nope', topic: 'hook', before: null }] } }] },
      { text: 'That capsule does not exist.' },
    );
    const events = await readEvents(await chat(ann, 'Move the capsule'));
    expect(events.some((e) => e.type === 'proposal')).toBe(false);
    const toolReply = ai.asked().at(-1)!.body.messages.find((m: any) => m.role === 'tool');
    expect(toolReply.content).toMatch(/^Error: .*Change 1/s);
  });

  it('lets a viewer ask, but offers no changes', async () => {
    const link = await t.call('PUT', `/api/projects/${pid}/link`, { cookie: ann, body: { role: 'viewer' } });
    await t.call('POST', `/api/share/${link.json.link.token}/join`, { cookie: bob });
    ai.queue({ text: 'The board has six topics.' });
    const events = await readEvents(await chat(bob, 'Summarise the board'));
    expect(events.at(-1)).toMatchObject({ type: 'done', answer: { actor: { id: 'ai:ollama:gpt-test' } } });
    expect(ai.asked().at(-1)!.body.tools.map((x: any) => x.function.name)).toEqual(['read_capsules', 'search_library']);
    // Each person has their own chat in a project.
    expect((await t.call('GET', `/api/projects/${pid}/chat`, { cookie: bob })).json.messages).toHaveLength(2);
  });

  it('talks to Claude through the beta API on the person’s key, with fallbacks and streamed tool input', async () => {
    const r = await t.call('POST', '/api/ai/connections', { cookie: ann, body: { provider: 'anthropic', key: ai.keys.anthropic } });
    expect(r.status).toBe(201);
    expect(r.json.connection).toMatchObject({ model: 'claude-opus-5-5', isDefault: false });
    const cid = r.json.connection.id;
    expect((await t.call('PATCH', `/api/ai/connections/${cid}`, { cookie: ann, body: { isDefault: true } })).json.connection.isDefault).toBe(true);

    ai.queue(
      { text: 'Let me propose.', tools: [{ name: 'propose_changes', input: { summary: 'Mark it', changes: [{ op: 'updateTopic', id: 't-limits', patch: { blurb: 'Where it stops working.' } }] } }] },
      { text: 'Done.' },
    );
    const events = await readEvents(await chat(ann, 'Describe the limits topic'));
    expect(events.at(-1)).toMatchObject({ type: 'done', answer: { text: 'Let me propose.\n\nDone.', actor: { name: 'Claude (claude-opus-5-5)' } } });
    expect(events.find((e) => e.type === 'proposal')?.proposal.lines).toEqual(['Change the description of “Limits”']);

    const [first, second] = ai.asked().slice(-2);
    expect(first.path).toBe('/v1/messages');
    expect(first.headers.authorization).toBe(`Bearer ${ai.keys.anthropic}`);
    expect(first.headers['anthropic-beta']).toContain('server-side-fallback-2026-07-01');
    expect(first.body).toMatchObject({ model: 'claude-opus-5-5', fallbacks: 'default', stream: true });
    expect(first.body.thinking).toBeUndefined();
    expect(first.body.tools.every((x: any) => x.eager_input_streaming === true)).toBe(true);
    // The tool round trip sends the assistant turn back as it came, then the tool result.
    expect(second.body.messages.at(-2).content.map((b: any) => b.type)).toEqual(['text', 'tool_use']);
    expect(second.body.messages.at(-1).content[0]).toMatchObject({ type: 'tool_result', tool_use_id: 'toolu_0' });
    expect(second.body.system).toBe(first.body.system);

    // The default moves to the other connection when it goes.
    expect((await t.call('DELETE', `/api/ai/connections/${cid}`, { cookie: ann })).status).toBe(200);
    expect((await t.call('GET', '/api/ai/connections', { cookie: ann })).json.connections).toMatchObject([{ id: openaiId, isDefault: true }]);
  });

  it('starts a chat over, keeping what was accepted', async () => {
    expect((await t.call('DELETE', `/api/projects/${pid}/chat`, { cookie: ann })).status).toBe(200);
    expect((await t.call('GET', `/api/projects/${pid}/chat`, { cookie: ann })).json).toEqual({ messages: [], proposals: [] });
    expect((await t.call('GET', `/api/projects/${pid}/chat`, { cookie: bob })).json.messages).toHaveLength(2);
    const board = (await t.call('GET', `/api/projects/${pid}`, { cookie: ann })).json.board;
    expect(board.topics.map((x: any) => x.id)).toContain('t-limits');
  });

  it('answers one question at a time, even sent twice at once', async () => {
    ai.queue({ text: 'One.' });
    const [a, b] = await Promise.all([chat(ann, 'First?'), chat(ann, 'Again?')]);
    const statuses = [a.status, b.status].sort();
    expect(statuses).toEqual([200, 409]);
    const busy = a.status === 409 ? a : b;
    expect((await busy.json()).code).toBe('AI_BUSY');
    await readEvents(a.status === 200 ? a : b);
    expect((await t.call('GET', `/api/projects/${pid}/chat`, { cookie: ann })).json.messages).toHaveLength(2);
  });

  it('keeps a model only if the connection offers it', async () => {
    const wrong = await t.call('PATCH', `/api/ai/connections/${openaiId}`, { cookie: ann, body: { model: 'gpt-tset' } });
    expect(wrong.status).toBe(400);
    expect(wrong.json.error).toContain('not among the models');
    const same = await t.call('PATCH', `/api/ai/connections/${openaiId}`, { cookie: ann, body: { model: 'gpt-test' } });
    expect(same.json.connection.model).toBe('gpt-test');
  });

  it('says plainly when nobody connected an AI', async () => {
    const eve = (await t.signUp('eve@example.com', 'Eve')).cookie;
    const own = (await t.call('POST', '/api/projects', { cookie: eve, body: { title: 'Eve’s' } })).json.project.id;
    const r = await t.request(`/api/projects/${own}/chat`, { method: 'POST', headers: { origin: APP, 'content-type': 'application/json', cookie: eve }, body: JSON.stringify({ text: 'Hi' }) });
    expect(r.status).toBe(409);
    expect((await r.json()).code).toBe('AI_NOT_CONNECTED');
  });
});
