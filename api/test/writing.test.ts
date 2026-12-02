// End-to-end tests of writing (lot 4): presets, custom prompts and who sees them, and drafts
// and checks from a fake AI, which are suggestions only.

import { beforeAll, describe, expect, it } from 'vitest';
import { readEvents, startFakeAi } from './fake-ai';
import { APP, setup } from './harness';

describe('writing', () => {
  let t: Awaited<ReturnType<typeof setup>>;
  let ai: Awaited<ReturnType<typeof startFakeAi>>;
  let ann = '';
  let bob = '';
  let eve = '';
  let pid = '';

  let n = 0;
  const ops = (cookie: string, list: unknown[]) => t.call('POST', `/api/projects/${pid}/ops`, { cookie, body: { since: 0, ops: list.map((op) => ({ id: `w${n++}`, op })) } });
  const board = async () => (await t.call('GET', `/api/projects/${pid}`, { cookie: ann })).json.board;

  beforeAll(async () => {
    ai = await startFakeAi();
    t = await setup({ OPENAI_BASE_URL: `${ai.url}/v1`, ANTHROPIC_BASE_URL: ai.url, OLLAMA_URL: ai.url });
    ann = (await t.signUp('ann@example.com', 'Ann')).cookie;
    bob = (await t.signUp('bob@example.com', 'Bob')).cookie;
    eve = (await t.signUp('eve@example.com', 'Eve')).cookie;
    pid = (await t.call('POST', '/api/projects', { cookie: ann, body: { title: 'Rents', template: 'thesis' } })).json.project.id;
    // Bob edits (invited), Eve views (through a link).
    const invite = await t.call('POST', `/api/projects/${pid}/invites`, { cookie: ann, body: { email: 'bob@example.com', role: 'editor' } });
    await t.call('POST', `/api/invites/${invite.json.inviteLink.split('/invite/')[1]}/accept`, { cookie: bob });
    const link = await t.call('PUT', `/api/projects/${pid}/link`, { cookie: ann, body: { role: 'viewer' } });
    await t.call('POST', `/api/share/${link.json.link.token}/join`, { cookie: eve });
    await t.call('POST', '/api/ai/connections', { cookie: ann, body: { provider: 'ollama', model: 'gpt-test' } });
  });

  it('starts a project from a preset: its topics and its writing settings', async () => {
    const b = await board();
    expect(b.topics.map((x: { title: string }) => x.title)).toEqual(['Unsorted', 'Introduction', 'Literature review', 'Method', 'Results', 'Discussion', 'Conclusion']);
    expect(b.writing).toEqual({ preset: 'thesis', citations: 'author-date', style: '', length: null });
    const r = await ops(ann, [{ op: 'updateWriting', patch: { style: 'For a jury of economists.', length: 9000 } }]);
    expect(r.json.results).toMatchObject([{ ok: true }]);
    expect((await board()).writing).toMatchObject({ style: 'For a jury of economists.', length: 9000 });
    expect((await ops(ann, [{ op: 'updateWriting', patch: { citations: 'mla' } }])).json.results[0].error).toBe('A citation style is notes, author-date or numbered.');
  });

  it('keeps your prompts private until you share them with a project you can edit', async () => {
    const body = { name: 'Punchier', body: 'Make {{text}} punchier.', scope: ['block', 'topic'], answers: 'text' };
    const mine = await t.call('POST', '/api/prompts', { cookie: bob, body });
    expect(mine.status).toBe(201);
    expect(mine.json.prompt).toMatchObject({ name: 'Punchier', scope: ['block', 'topic'], answers: 'text', projectId: null, mine: true, owner: { name: 'Bob' } });
    expect((await t.call('GET', `/api/prompts?project=${pid}`, { cookie: ann })).json.prompts).toEqual([]);

    const shared = await t.call('PATCH', `/api/prompts/${mine.json.prompt.id}`, { cookie: bob, body: { ...body, projectId: pid } });
    expect(shared.json.prompt).toMatchObject({ projectId: pid, projectTitle: 'Rents' });
    const seen = (await t.call('GET', `/api/prompts?project=${pid}`, { cookie: ann })).json.prompts;
    expect(seen).toMatchObject([{ name: 'Punchier', mine: false, owner: { name: 'Bob' } }]);
    // Only its owner changes it; a viewer cannot share into the project; a stranger sees nothing.
    expect((await t.call('PATCH', `/api/prompts/${mine.json.prompt.id}`, { cookie: ann, body })).status).toBe(404);
    expect((await t.call('DELETE', `/api/prompts/${mine.json.prompt.id}`, { cookie: ann })).status).toBe(404);
    expect((await t.call('POST', '/api/prompts', { cookie: eve, body: { ...body, projectId: pid } })).json.code).toBe('READ_ONLY');
    const stranger = (await t.signUp('zed@example.com', 'Zed')).cookie;
    expect((await t.call('GET', `/api/prompts?project=${pid}`, { cookie: stranger })).status).toBe(404);

    const bad = await t.call('POST', '/api/prompts', { cookie: bob, body: { ...body, scope: [] } });
    expect(bad.status).toBe(400);
    expect(bad.json.code).toBe('INVALID_PROMPT');
    expect((await t.call('DELETE', `/api/prompts/${mine.json.prompt.id}`, { cookie: bob })).status).toBe(200);
    expect((await t.call('GET', `/api/prompts?project=${pid}`, { cookie: ann })).json.prompts).toEqual([]);
  });

  it('drafts a section as suggestions, and saves nothing', async () => {
    await ops(ann, [
      { op: 'addCapsule', capsule: { id: 'c-rise', title: 'Rents rose', topic: 'introduction', type: 'study', detail: 'Rents rose 30% in ten years.' } },
      { op: 'addCapsule', capsule: { id: 'c-why', title: 'Why', topic: 'introduction', type: 'idea', text: 'Supply did not follow.' } },
      { op: 'addCapsule', capsule: { id: 'c-loose', title: 'Loose', type: 'idea' } },
    ]);
    ai.queue({ json: { blocks: [
      { id: 'c-why', text: 'Supply did *not* follow demand.' },
      { id: 'c-rise', text: 'Rents rose by **30%** in a decade.' },
      { id: 'c-loose', text: 'Not in this section.' },
      { id: 'c-rise', text: 'A second answer for the same block.' },
    ], note: 'Kept to the material.' } });
    const before = JSON.stringify(await board());
    const r = await t.call('POST', `/api/projects/${pid}/write`, { cookie: ann, body: { prompt: 'draft', target: { topic: 'introduction' } } });
    expect(r.status).toBe(200);
    expect(r.json).toEqual({
      answers: 'text', note: 'Kept to the material.', model: 'gpt-test',
      suggestions: [{ capsuleId: 'c-rise', text: 'Rents rose by **30%** in a decade.' }, { capsuleId: 'c-why', text: 'Supply did *not* follow demand.' }],
    });
    expect(JSON.stringify(await board())).toBe(before);
    // The AI was given the section, the capsules with their ids, and the project's style.
    const asked = ai.asked().at(-1)!.body.messages;
    expect(asked[0].content).toContain('"blocks"');
    expect(asked.at(-1).content).toContain('[c-rise] Rents rose (Study by others)\nMaterial: Rents rose 30% in ten years.');
    expect(asked.at(-1).content).toContain('Style: For a jury of economists.');
    expect(asked.at(-1).content).not.toContain('c-loose');
  });

  it('checks a block for claims without a source, with your own prompt', async () => {
    const own = await t.call('POST', '/api/prompts', { cookie: ann, body: { name: 'Doubt', body: 'Doubt everything in {{text}}.', scope: ['block'], answers: 'check' } });
    ai.queue({ json: { checks: [{ id: 'c-why', check: 'Which supply figures?' }] } });
    const r = await t.call('POST', `/api/projects/${pid}/write`, { cookie: ann, body: { prompt: own.json.prompt.id, target: { block: 'c-why' }, ask: 'Be brief.' } });
    expect(r.json).toMatchObject({ answers: 'check', suggestions: [{ capsuleId: 'c-why', check: 'Which supply figures?' }] });
    const asked = ai.asked().at(-1)!.body.messages.at(-1).content as string;
    expect(asked).toContain('Doubt everything in [c-why]\nSupply did not follow..');
    expect(asked).toContain('The capsules, each with its id:');
    expect(asked).toContain('Be brief.');
    // Nothing to check is an answer too.
    ai.queue({ json: { checks: [] } });
    expect((await t.call('POST', `/api/projects/${pid}/write`, { cookie: ann, body: { prompt: 'check-sources', target: { block: 'c-why' } } })).json.suggestions).toEqual([]);
  });

  it('lets the chat read the whole text of a capsule, which the outline only cuts short', async () => {
    const long = `Supply did not follow. ${'More words. '.repeat(40)}The end.`;
    await ops(ann, [{ op: 'updateCapsule', id: 'c-why', patch: { text: long } }]);
    ai.queue({ tools: [{ name: 'read_capsules', input: { ids: ['c-why'] } }] }, { text: 'Read it.' });
    await readEvents(await t.request(`/api/projects/${pid}/chat`, {
      method: 'POST', headers: { origin: APP, 'content-type': 'application/json', cookie: ann }, body: JSON.stringify({ text: 'Tighten the Why block.' }),
    }));
    const asked = ai.asked().at(-1)!.body.messages as { role: string; content: string }[];
    expect(asked[0].content).not.toContain('The end.');
    expect(asked.find((m) => m.role === 'tool')!.content).toContain('The end.');
  });

  it('refuses what it cannot run, and viewers', async () => {
    const run = (cookie: string, body: unknown) => t.call('POST', `/api/projects/${pid}/write`, { cookie, body });
    expect((await run(eve, { prompt: 'draft', target: { topic: 'introduction' } })).json.code).toBe('READ_ONLY');
    expect((await run(ann, { prompt: 'outline', target: { topic: 'introduction' } })).status).toBe(400);
    expect((await run(ann, { prompt: 'introduction', target: { topic: 'introduction' } })).json.error).toMatch(/does not run on a section/);
    expect((await run(ann, { prompt: 'draft', target: { topic: 'method' } })).json.error).toMatch(/no capsules yet/);
    expect((await run(ann, { prompt: 'draft', target: { block: 'c-gone' } })).status).toBe(400);
    expect((await run(ann, { prompt: 'pr_nope', target: { block: 'c-why' } })).status).toBe(404);
    // Bob's AI is not connected: the AI routes say so.
    expect((await run(bob, { prompt: 'draft', target: { block: 'c-why' } })).json.code).toBe('AI_NOT_CONNECTED');
    ai.queue({ json: { blocks: [] } });
    expect((await run(ann, { prompt: 'draft', target: { block: 'c-why' } })).json.code).toBe('AI_BAD_REQUEST');
  });
});
