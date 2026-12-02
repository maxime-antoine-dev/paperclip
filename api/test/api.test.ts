// End-to-end tests of the HTTP API, over real HTTP against a temporary database: accounts,
// projects, the change log, link sharing, email invitations and the source library.

import fs from 'node:fs';
import path from 'node:path';
import { describe, expect, it, beforeAll } from 'vitest';
import { applyOp, type LoggedOp } from '@paperclip/core/ops';
import type { Board } from '@paperclip/core/model';
import { APP, setup } from './harness';

describe('API', () => {
  let t: Awaited<ReturnType<typeof setup>>;
  let ann = '';
  let bob = '';
  let eve = '';
  let pid = '';

  beforeAll(async () => {
    t = await setup();
    ann = (await t.signUp('ann@example.com', 'Ann')).cookie;
    bob = (await t.signUp('bob@example.com', 'Bob')).cookie;
    eve = (await t.signUp('eve@example.com', 'Eve')).cookie;
    expect(ann && bob && eve).toBeTruthy();
  });

  it('creates a project from a template and lists it for its owner only', async () => {
    const r = await t.call('POST', '/api/projects', { cookie: ann, body: { title: 'Chess article', template: 'article' } });
    expect(r.status).toBe(201);
    pid = r.json.project.id;
    const p = await t.call('GET', `/api/projects/${pid}`, { cookie: ann });
    expect(p.json.project.role).toBe('owner');
    expect(p.json.board.topics.map((x: { title: string }) => x.title)).toContain('Counter-arguments');
    expect((await t.call('GET', '/api/projects', { cookie: ann })).json.projects).toHaveLength(1);
    expect((await t.call('GET', '/api/projects', { cookie: eve })).json.projects).toHaveLength(0);
    expect((await t.call('GET', `/api/projects/${pid}`, { cookie: eve })).status).toBe(404);
    expect((await t.call('GET', `/api/projects/${pid}`)).status).toBe(404);
  });

  it('applies changes, logs them, and lets another device replay the log to the same board', async () => {
    const start = (await t.call('GET', `/api/projects/${pid}`, { cookie: ann })).json as { board: Board; version: number };
    const ops = [
      { id: 'op-1', op: { op: 'addCapsule', capsule: { id: 'c-kasparov', title: 'Kasparov 1989', type: 'quote', topic: 'hook' } } },
      { id: 'op-2', op: { op: 'updateCapsule', id: 'c-kasparov', patch: { status: 'ready', source: 'Playboy, Nov 1989' } } },
      { id: 'op-3', op: { op: 'updateCapsule', id: 'c-missing', patch: { title: 'x' } } },
    ];
    const r = await t.call('POST', `/api/projects/${pid}/ops`, { cookie: ann, body: { since: start.version, ops } });
    expect(r.status).toBe(200);
    expect(r.json.results.map((x: { ok: boolean }) => x.ok)).toEqual([true, true, false]);
    expect(r.json.results[2].error).toMatch(/no longer exists/);
    expect(r.json.version).toBe(2);

    // A retry of the same changes is acknowledged without applying them twice.
    const again = await t.call('POST', `/api/projects/${pid}/ops`, { cookie: ann, body: { since: 2, ops: ops.slice(0, 2) } });
    expect(again.json.version).toBe(2);
    expect(again.json.entries).toEqual([]);

    const log = await t.call('GET', `/api/projects/${pid}/ops?since=0`, { cookie: ann });
    const replayed = (log.json.entries as LoggedOp[]).reduce((b, e) => applyOp(b, e.op, { at: e.at, by: e.by }), start.board);
    const server = (await t.call('GET', `/api/projects/${pid}`, { cookie: ann })).json.board as Board;
    expect(replayed).toEqual(server);
    expect(server.capsules[0].origin).toMatchObject({ kind: 'user', name: 'Ann' });
  });

  it('shares by link: anonymous people view, signed-in people join, turning it off removes them', async () => {
    const on = await t.call('PUT', `/api/projects/${pid}/link`, { cookie: ann, body: { role: 'viewer' } });
    const token = on.json.link.token as string;
    const anon = { 'x-share-token': token };
    expect((await t.call('GET', `/api/projects/${pid}`, { headers: anon })).json.project.role).toBe('viewer');
    expect((await t.call('GET', `/api/share/${token}`)).json.project.title).toBe('Chess article');
    const write = { since: 0, ops: [{ id: 'op-x', op: { op: 'addTopic', topic: { title: 'Nope' } } }] };
    expect((await t.call('POST', `/api/projects/${pid}/ops`, { headers: anon, body: write })).status).toBe(403);

    expect((await t.call('POST', `/api/share/${token}/join`, { cookie: eve })).json.role).toBe('viewer');
    expect((await t.call('POST', `/api/projects/${pid}/ops`, { cookie: eve, body: write })).status).toBe(403);

    await t.call('PUT', `/api/projects/${pid}/link`, { cookie: ann, body: { role: 'editor' } });
    expect((await t.call('POST', `/api/projects/${pid}/ops`, { cookie: eve, body: write })).status).toBe(200);
    // Still anonymous: an edit link only lets signed-in people edit.
    expect((await t.call('POST', `/api/projects/${pid}/ops`, { headers: anon, body: write })).status).toBe(403);

    await t.call('PUT', `/api/projects/${pid}/link`, { cookie: ann, body: { role: null } });
    expect((await t.call('GET', `/api/projects/${pid}`, { cookie: eve })).status).toBe(404);
    expect((await t.call('GET', `/api/projects/${pid}`, { headers: anon })).status).toBe(404);
    expect((await t.call('GET', `/api/share/${token}`)).status).toBe(404);
  });

  it('invites by email: only the invited address can accept', async () => {
    const r = await t.call('POST', `/api/projects/${pid}/invites`, { cookie: ann, body: { email: 'Bob@Example.com', role: 'editor' } });
    expect(r.status).toBe(201);
    const mail = t.mails().at(-1)!;
    expect(mail.to).toBe('bob@example.com');
    expect(mail.subject).toBe('Ann shared “Chess article” with you');
    const token = mail.text.match(/\/invite\/([\w-]+)/)![1];
    expect(r.json.inviteLink).toContain(token);

    expect((await t.call('GET', `/api/invites/${token}`)).json).toMatchObject({ email: 'bob@example.com', status: 'pending', invitedBy: 'Ann' });
    const wrong = await t.call('POST', `/api/invites/${token}/accept`, { cookie: eve });
    expect(wrong.status).toBe(403);
    expect(wrong.json.error).toMatch(/sent to bob@example.com/);
    expect((await t.call('POST', `/api/invites/${token}/accept`, { cookie: bob })).json.projectId).toBe(pid);
    expect((await t.call('GET', '/api/projects', { cookie: bob })).json.projects[0]).toMatchObject({ id: pid, role: 'editor' });
    expect((await t.call('POST', `/api/invites/${token}/accept`, { cookie: eve })).status).toBe(410);

    const sharing = await t.call('GET', `/api/projects/${pid}/sharing`, { cookie: ann });
    expect(sharing.json.members.map((m: { email: string; role: string }) => `${m.email}:${m.role}`))
      .toEqual(['ann@example.com:owner', 'bob@example.com:editor']);
    expect((await t.call('GET', `/api/projects/${pid}/sharing`, { cookie: bob })).status).toBe(403);
  });

  it('lets only the owner manage members and delete the project', async () => {
    await t.call('PATCH', `/api/projects/${pid}/members/${(await t.call('GET', '/api/me', { cookie: bob })).json.user.id}`, { cookie: ann, body: { role: 'viewer' } });
    expect((await t.call('PATCH', `/api/projects/${pid}`, { cookie: bob, body: { title: 'Renamed' } })).status).toBe(403);
    expect((await t.call('DELETE', `/api/projects/${pid}`, { cookie: bob })).status).toBe(403);
    expect((await t.call('PATCH', `/api/projects/${pid}`, { cookie: ann, body: { title: 'Renamed' } })).status).toBe(200);
  });

  it('stores images and serves them only to people with access', async () => {
    const png = Buffer.from('iVBORw0KGgoAAAANSUhEUgAAAAEAAAABCAYAAAAfFcSJAAAADUlEQVR42mP8z8BQDwAEhQGAhKmMIQAAAABJRU5ErkJggg==', 'base64');
    const form = new FormData();
    form.append('file', new File([png], 'dot.png', { type: 'image/png' }));
    const up = await t.request(`/api/projects/${pid}/files`, { method: 'POST', headers: { origin: APP, cookie: ann }, body: form });
    expect(up.status).toBe(201);
    const { id } = await up.json();
    const got = await t.request(`/api/projects/${pid}/files/${id}`, { headers: { cookie: ann } });
    expect(got.headers.get('content-type')).toBe('image/png');
    expect(Buffer.from(await got.arrayBuffer())).toEqual(png);
    expect((await t.request(`/api/projects/${pid}/files/${id}`, { headers: { cookie: eve } })).status).toBe(404);

    const svg = new FormData();
    svg.append('file', new File(['<svg/>'], 'x.svg', { type: 'image/svg+xml' }));
    expect((await t.request(`/api/projects/${pid}/files`, { method: 'POST', headers: { origin: APP, cookie: ann }, body: svg })).status).toBe(415);
  });

  it('imports a board file and exports it back', async () => {
    const legacy = { meta: { title: 'Old board' }, topics: [{ id: 'inbox', title: 'Unsorted' }], capsules: [{ id: 'c-1', title: 'One', type: 'idea', status: 'new', topic: 'inbox' }] };
    const r = await t.call('POST', '/api/projects', { cookie: ann, body: { import: legacy } });
    expect(r.status).toBe(201);
    expect(r.json.project.title).toBe('Old board');
    const exp = await t.call('GET', `/api/projects/${r.json.project.id}/export`, { cookie: ann });
    expect(exp.res.headers.get('content-disposition')).toMatch(/Old-board\.paperclip\.json/);
    expect(exp.json).toMatchObject({ format: 'paperclip-board', title: 'Old board', capsules: [{ id: 'c-1', title: 'One' }] });
    const bad = await t.call('POST', '/api/projects', { cookie: ann, body: { import: { hello: 1 } } });
    expect(bad.status).toBe(400);
    expect(bad.json.error).toMatch(/not a board/);
  });

  it('deletes a project for everyone', async () => {
    expect((await t.call('DELETE', `/api/projects/${pid}`, { cookie: ann })).status).toBe(200);
    expect((await t.call('GET', `/api/projects/${pid}`, { cookie: ann })).status).toBe(404);
    expect((await t.call('GET', '/api/projects', { cookie: bob })).json.projects).toHaveLength(0);
  });

  it('refuses state changes sent from another site', async () => {
    const r = await t.call('POST', '/api/projects', { cookie: ann, body: { title: 'x' }, headers: { origin: 'https://evil.example' } });
    expect(r.status).toBe(403);
  });
});

describe('invite-only sign-up', () => {
  it('creates accounts only for allowed or invited addresses', async () => {
    const t = await setup({ SIGNUP: 'invite-only', ALLOWED_EMAILS: 'admin@example.com, @team.example' });
    expect((await t.signUp('stranger@example.com')).status).toBe(403);
    expect((await t.signUp('admin@example.com')).status).toBe(200);
    const colleague = await t.signUp('kim@team.example');
    expect(colleague.status).toBe(200);
    const p = await t.call('POST', '/api/projects', { cookie: colleague.cookie, body: { title: 'P' } });
    await t.call('POST', `/api/projects/${p.json.project.id}/invites`, { cookie: colleague.cookie, body: { email: 'guest@example.com', role: 'viewer' } });
    expect((await t.signUp('guest@example.com')).status).toBe(200);
  });
});

describe('source library (lot 2)', () => {
  let t: Awaited<ReturnType<typeof setup>>;
  let ann = '';
  let bob = '';
  let eve = '';
  let pid = '';
  let annSource = '';
  let pdfSource = '';
  const PDF = Buffer.from('%PDF-1.4\n% a tiny test document\n%%EOF\n');

  async function form(method: string, url: string, cookie: string, fields: Record<string, string | File>) {
    const body = new FormData();
    for (const [k, v] of Object.entries(fields)) body.append(k, v);
    const res = await t.request(`${url}`, { method, headers: { origin: APP, cookie }, body });
    return { status: res.status, json: await res.clone().json().catch(() => null), res };
  }
  const op = (id: string, o: unknown) => ({ id, op: o });
  const ops = (cookie: string, list: unknown[]) => t.call('POST', `/api/projects/${pid}/ops`, { cookie, body: { since: 0, ops: list } });
  const library = async (cookie: string) => (await t.call('GET', '/api/sources', { cookie })).json.sources as { id: string; title: string; check: string; projects: { id: string }[] }[];

  beforeAll(async () => {
    t = await setup();
    ann = (await t.signUp('ann@example.com', 'Ann')).cookie;
    bob = (await t.signUp('bob@example.com', 'Bob')).cookie;
    eve = (await t.signUp('eve@example.com', 'Eve')).cookie;
    pid = (await t.call('POST', '/api/projects', { cookie: ann, body: { title: 'Chess', template: 'article' } })).json.project.id;
    const link = await t.call('PUT', `/api/projects/${pid}/link`, { cookie: ann, body: { role: 'editor' } });
    await t.call('POST', `/api/share/${link.json.link.token}/join`, { cookie: bob });
  });

  it('keeps one library per account and guesses the kind', async () => {
    const r = await t.call('POST', '/api/sources', { cookie: ann, body: { source: { title: 'Gender gap in chess', doi: 'https://doi.org/10.1000/gap', note: 'Ann only' } } });
    expect(r.status).toBe(201);
    expect(r.json.source).toMatchObject({ kind: 'article', kindUnsure: false, doi: '10.1000/gap', visibility: 'friends' });
    annSource = r.json.source.id;
    expect((await library(ann)).map((s) => s.id)).toEqual([annSource]);
    expect(await library(eve)).toEqual([]);
    expect((await t.call('PATCH', `/api/sources/${annSource}`, { cookie: eve, body: { title: 'Mine now' } })).status).toBe(404);
    expect((await t.call('DELETE', `/api/sources/${annSource}`, { cookie: eve })).status).toBe(404);
    expect((await t.call('POST', '/api/sources', { body: { source: { title: 'x' } } })).status).toBe(401);
    expect((await t.call('POST', '/api/sources', { cookie: ann, body: { source: { year: 2000 } } })).status).toBe(400);
  });

  it('edits a source; choosing a kind settles it, and Hide from friends is stored', async () => {
    const guessed = await t.call('POST', '/api/sources', { cookie: ann, body: { source: { title: 'Some page', url: 'https://example.org/x' } } });
    expect(guessed.json.source).toMatchObject({ kind: 'web', kindUnsure: true });
    const r = await t.call('PATCH', `/api/sources/${guessed.json.source.id}`, { cookie: ann, body: { kind: 'news', visibility: 'private', tags: 'chess, women' } });
    expect(r.json.source).toMatchObject({ kind: 'news', kindUnsure: false, visibility: 'private', tags: ['chess', 'women'] });
    expect((await t.call('PATCH', `/api/sources/${guessed.json.source.id}`, { cookie: ann, body: { year: 'soon' } })).status).toBe(400);
    expect((await t.call('PATCH', `/api/sources/${guessed.json.source.id}`, { cookie: ann, body: { title: '', url: '' } })).json.error).toMatch(/title or a link/);
  });

  it('stores a document, refuses scripts, and reuses an identical drop', async () => {
    const pdf = new File([PDF], 'Smith_2019.pdf', { type: 'application/pdf' });
    const r = await form('POST', '/api/sources', ann, { file: pdf, reuse: 'true' });
    expect(r.status).toBe(201);
    expect(r.json.source).toMatchObject({ title: 'Smith 2019', kind: 'report', kindUnsure: true, file: { name: 'Smith_2019.pdf', mime: 'application/pdf', size: PDF.length } });
    pdfSource = r.json.source.id;
    const got = await t.request(`/api/sources/${pdfSource}/file`, { headers: { cookie: ann } });
    expect(got.headers.get('content-type')).toBe('application/pdf');
    expect(got.headers.get('content-disposition')).toMatch(/^inline; filename="Smith_2019.pdf"/);
    expect(Buffer.from(await got.arrayBuffer())).toEqual(PDF);
    const etag = got.headers.get('etag')!;
    expect((await t.request(`/api/sources/${pdfSource}/file`, { headers: { cookie: ann, 'if-none-match': etag } })).status).toBe(304);
    expect((await t.request(`/api/sources/${pdfSource}/file`, { headers: { cookie: eve } })).status).toBe(404);

    const again = await form('POST', '/api/sources', ann, { file: new File([PDF], 'renamed.pdf', { type: 'application/pdf' }), reuse: 'true' });
    expect(again.status).toBe(200);
    expect(again.json).toMatchObject({ reused: true, source: { id: pdfSource } });
    const sameLink = await t.call('POST', '/api/sources', { cookie: ann, body: { source: { url: 'https://doi.org/10.1000/GAP' }, reuse: true } });
    expect(sameLink.json).toMatchObject({ reused: true, source: { id: annSource } });

    expect((await form('POST', '/api/sources', ann, { file: new File(['<script>alert(1)</script>'], 'x.pdf', { type: 'text/html' }) })).status).toBe(415);
    expect((await form('POST', '/api/sources', ann, { file: new File(['<svg/>'], 'x.svg', { type: 'image/svg+xml' }) })).status).toBe(415);
    const txt = await form('POST', '/api/sources', ann, { file: new File(['notes'], 'notes.txt', { type: 'text/plain' }), source: JSON.stringify({ title: 'Interview notes', kind: 'interview' }) });
    expect(txt.json.source).toMatchObject({ title: 'Interview notes', kind: 'interview', kindUnsure: false });
    const dl = await t.request(`/api/sources/${txt.json.source.id}/file`, { headers: { cookie: ann } });
    expect(dl.headers.get('content-disposition')).toMatch(/^attachment;/);
    expect(dl.headers.get('x-content-type-options')).toBe('nosniff');
  });

  it('refuses a document over the size limit before reading it', async () => {
    const small = await setup({ MAX_DOCUMENT_MB: '1' });
    const cookie = (await small.signUp('zoe@example.com')).cookie;
    const big = new FormData();
    big.append('file', new File([Buffer.alloc(3 * 1024 * 1024)], 'big.pdf', { type: 'application/pdf' }));
    const r = await small.request(`/api/sources`, { method: 'POST', headers: { origin: APP, cookie }, body: big });
    expect(r.status).toBe(413);
  });

  it('lets a capsule cite your own sources, or ones the project already cites, and no others', async () => {
    const eveSource = (await t.call('POST', '/api/sources', { cookie: eve, body: { source: { title: 'Eve private' } } })).json.source.id;
    const r = await ops(ann, [op('o1', { op: 'addCapsule', capsule: { id: 'c-gap', title: 'Gap', sourceId: annSource, locator: 'p. 4' } })]);
    expect(r.json.results[0].ok).toBe(true);
    const bobTries = await ops(bob, [
      op('o2', { op: 'addCapsule', capsule: { id: 'c-eve', title: 'Eve', sourceId: eveSource } }),
      op('o3', { op: 'addCapsule', capsule: { id: 'c-reuse', title: 'Reuse', sourceId: annSource } }),
      op('o4', { op: 'updateCapsule', id: 'c-gap', patch: { sourceId: 'src_doesnotexist' } }),
    ]);
    expect(bobTries.json.results.map((x: { ok: boolean; error?: string }) => x.error ?? 'ok'))
      .toEqual(['That source is not in your library.', 'ok', 'That source is no longer in any library.']);
    expect((await library(ann)).find((s) => s.id === annSource)?.projects).toEqual([{ id: pid, title: 'Chess' }]);
  });

  it('shows the cited sources to project members, without the owner notes', async () => {
    await ops(ann, [op('o5', { op: 'addCapsule', capsule: { id: 'c-pdf', title: 'The PDF', sourceId: pdfSource } })]);
    const seen = (await t.call('GET', `/api/projects/${pid}/sources`, { cookie: bob })).json.sources;
    expect(seen.map((s: { id: string }) => s.id).sort()).toEqual([annSource, pdfSource].sort());
    expect(seen[0]).not.toHaveProperty('note');
    expect(seen[0]).not.toHaveProperty('visibility');
    expect(seen[0].owner).toMatchObject({ name: 'Ann' });
    const file = await t.request(`/api/projects/${pid}/sources/${pdfSource}/file`, { headers: { cookie: bob } });
    expect(Buffer.from(await file.arrayBuffer())).toEqual(PDF);
    expect((await t.request(`/api/projects/${pid}/sources/${pdfSource}/file`, { headers: { cookie: eve } })).status).toBe(404);
    // A source the project does not cite is not reachable through it.
    const other = (await t.call('POST', '/api/sources', { cookie: ann, body: { source: { title: 'Uncited' } } })).json.source.id;
    expect((await t.request(`/api/projects/${pid}/sources/${other}/file`, { headers: { cookie: bob } })).status).toBe(404);
    // Unlinking the capsule stops the project citing it.
    await ops(ann, [op('o6', { op: 'updateCapsule', id: 'c-pdf', patch: { sourceId: '' } })]);
    expect((await t.call('GET', `/api/projects/${pid}/sources`, { cookie: bob })).json.sources.map((s: { id: string }) => s.id)).toEqual([annSource]);
  });

  it('tells open boards when a cited source changes', async () => {
    const events: string[] = [];
    const stop = t.subscribe(pid, (e) => events.push(e.type));
    await t.call('PATCH', `/api/sources/${annSource}`, { cookie: ann, body: { title: 'Gender gap in chess, revised' } });
    stop();
    expect(events).toEqual(['sources']);
    expect((await t.call('GET', `/api/projects/${pid}/sources`, { cookie: bob })).json.sources[0].title).toBe('Gender gap in chess, revised');
  });

  it('imports a chatbot answer into the library, marked to check', async () => {
    const before = (await library(ann)).length;
    const r = await t.call('POST', '/api/import', {
      cookie: ann,
      body: {
        target: { kind: 'library' }, markToCheck: true,
        sources: [{ key: 's1', fields: { title: 'From a chat', url: 'https://youtube.com/watch?v=q' } }, { key: 's2', use: annSource, fields: {} }],
        capsules: [{ title: 'Ignored in library mode', type: 'idea' }],
      },
    });
    expect(r.status).toBe(201);
    expect(r.json).toMatchObject({ sourcesAdded: 1, sourcesReused: 1, capsulesAdded: 0, projectId: null });
    const lib = await library(ann);
    expect(lib).toHaveLength(before + 1);
    expect(lib.find((s) => s.title === 'From a chat')?.check).toMatch(/^Imported/);
  });

  it('imports topics and capsules into a project and topic, pointing at reused sources', async () => {
    const events: string[] = [];
    const stop = t.subscribe(pid, (e) => events.push(e.type));
    const r = await t.call('POST', '/api/import', {
      cookie: bob,
      body: {
        target: { kind: 'project', projectId: pid, topicId: 'context' }, markToCheck: false,
        sources: [{ key: 's1', fields: { title: 'Bob source', isbn: '0-306-40615-2' } }],
        topics: [{ key: 't1', title: 'Imported topic' }],
        capsules: [
          { title: 'In the new topic', type: 'quote', source: 's1', locator: 'p. 9', topic: 't1' },
          { title: 'In the chosen topic', type: 'event' },
        ],
      },
    });
    stop();
    expect(r.status).toBe(201);
    expect(events).toEqual(['version']);
    const board = (await t.call('GET', `/api/projects/${pid}`, { cookie: ann })).json.board as Board;
    const topic = board.topics.find((x) => x.title === 'Imported topic')!;
    const bobSource = (await library(bob))[0];
    expect(board.capsules.find((c) => c.title === 'In the new topic')).toMatchObject({ topic: topic.id, sourceId: bobSource.id, locator: 'p. 9', check: '' });
    expect(board.capsules.find((c) => c.title === 'In the chosen topic')).toMatchObject({ topic: 'context' });
    expect(board.capsules.find((c) => c.title === 'In the chosen topic')).not.toHaveProperty('sourceId');
    expect((await t.call('GET', `/api/projects/${pid}/sources`, { cookie: ann })).json.sources.map((s: { title: string }) => s.title)).toContain('Bob source');
  });

  it('imports into a new project, and lands all or nothing', async () => {
    const created = await t.call('POST', '/api/import', {
      cookie: eve,
      body: {
        target: { kind: 'new-project', title: 'From ChatGPT' }, markToCheck: true,
        sources: [{ key: 's1', fields: { title: 'Eve paper', doi: '10.9/eve' } }],
        topics: [{ key: 't1', title: 'Hook' }],
        capsules: [{ title: 'First', type: 'study', source: 's1', topic: 't1' }],
      },
    });
    expect(created.status).toBe(201);
    const p = (await t.call('GET', `/api/projects/${created.json.projectId}`, { cookie: eve })).json;
    expect(p.project.title).toBe('From ChatGPT');
    expect(p.board.topics.map((x: { title: string }) => x.title)).toEqual(['Unsorted', 'Hook']);
    expect(p.board.capsules[0]).toMatchObject({ title: 'First', check: 'Imported: check this against its source.' });

    const before = (await library(eve)).length;
    const failing = await t.call('POST', '/api/import', {
      cookie: eve,
      body: {
        target: { kind: 'new-project', title: 'Broken' }, markToCheck: false,
        sources: [{ key: 's1', fields: { title: 'Should not stay' } }],
        capsules: [{ title: 'Bad kind', type: 'meme', source: 's1' }],
      },
    });
    expect(failing.status).toBe(400);
    expect(failing.json.error).toMatch(/Unknown kind/);
    expect(await library(eve)).toHaveLength(before);
    expect((await t.call('GET', '/api/projects', { cookie: eve })).json.projects.map((x: { title: string }) => x.title)).not.toContain('Broken');

    const intoOthers = await t.call('POST', '/api/import', { cookie: eve, body: { target: { kind: 'project', projectId: pid, topicId: 'inbox' }, capsules: [{ title: 'x', type: 'idea' }] } });
    expect(intoOthers.status).toBe(404);
    const stealing = await t.call('POST', '/api/import', { cookie: eve, body: { target: { kind: 'library' }, sources: [{ key: 's', use: annSource, fields: {} }] } });
    expect(stealing.status).toBe(400);
    expect((await t.call('POST', '/api/import', { cookie: eve, body: { target: { kind: 'library' } } })).status).toBe(400);
  });

  it('exports the library, or a selection of it', async () => {
    const all = await t.call('GET', '/api/sources/export', { cookie: ann });
    expect(all.res.headers.get('content-disposition')).toMatch(/paperclip-library-\d{4}-\d{2}-\d{2}\.json/);
    expect(all.json).toMatchObject({ format: 'paperclip-library', formatVersion: 1 });
    expect(all.json.sources.find((s: { id: string }) => s.id === pdfSource).file).toMatchObject({ name: 'Smith_2019.pdf' });
    const some = await t.call('GET', `/api/sources/export?ids=${annSource},nope`, { cookie: ann });
    expect(some.json.sources.map((s: { id: string }) => s.id)).toEqual([annSource]);
    expect(some.json.sources[0].note).toBe('Ann only');
  });

  it('exports a project with its sources and imports it back without duplicating them', async () => {
    const exp = (await t.call('GET', `/api/projects/${pid}/export`, { cookie: ann })).json;
    expect(exp.formatVersion).toBe(2);
    const own = exp.sources.find((s: { id: string }) => s.id === annSource);
    expect(own.note).toBe('Ann only');
    const bobsView = (await t.call('GET', `/api/projects/${pid}/export`, { cookie: bob })).json;
    expect(bobsView.sources.find((s: { id: string }) => s.id === annSource).note).toBe('');

    const annBefore = (await library(ann)).length;
    const back = await t.call('POST', '/api/projects', { cookie: ann, body: { import: exp } });
    expect(back.status).toBe(201);
    expect(back.json.warnings.join(' ')).toMatch(/matched your library/);
    const annAfter = await library(ann);
    // Ann's own sources are reused; Bob's source, which she does not own, arrives as a copy.
    expect(annAfter).toHaveLength(annBefore + 1);
    const copy = (await t.call('GET', `/api/projects/${back.json.project.id}`, { cookie: ann })).json.board as Board;
    expect(copy.capsules.find((c) => c.id === 'c-gap')?.sourceId).toBe(annSource);

    const eveBefore = (await library(eve)).length;
    const theirs = await t.call('POST', '/api/projects', { cookie: eve, body: { import: exp } });
    const eveBoard = (await t.call('GET', `/api/projects/${theirs.json.project.id}`, { cookie: eve })).json.board as Board;
    const eveLib = await library(eve);
    expect(eveLib.length).toBeGreaterThan(eveBefore);
    expect(eveLib.map((s) => s.id)).toContain(eveBoard.capsules.find((c) => c.id === 'c-gap')?.sourceId);
    expect(eveLib.find((s) => s.title.startsWith('Gender gap'))?.projects.map((x) => x.id)).toEqual([theirs.json.project.id]);

    // A version 1 export still imports.
    const v1 = { format: 'paperclip-board', formatVersion: 1, topics: [{ id: 'inbox', title: 'Unsorted' }], capsules: [{ id: 'c-1', title: 'Old' }] };
    expect((await t.call('POST', '/api/projects', { cookie: eve, body: { import: v1 } })).status).toBe(201);
  });

  it('deletes a source: its document goes, capsules keep a dangling link', async () => {
    const file = path.join(t.dataDir, 'sources');
    const owner = (await t.call('GET', '/api/me', { cookie: ann })).json.user.id;
    const doomed = (await form('POST', '/api/sources', ann, { file: new File(['x'], 'doomed.txt', { type: 'text/plain' }) })).json.source.id;
    await ops(ann, [op('o7', { op: 'addCapsule', capsule: { id: 'c-doomed', title: 'Doomed', sourceId: doomed } })]);
    expect(fs.existsSync(path.join(file, owner, doomed))).toBe(true);
    expect((await t.call('DELETE', `/api/sources/${doomed}`, { cookie: ann })).status).toBe(200);
    expect(fs.existsSync(path.join(file, owner, doomed))).toBe(false);
    const board = (await t.call('GET', `/api/projects/${pid}`, { cookie: ann })).json.board as Board;
    expect(board.capsules.find((c) => c.id === 'c-doomed')?.sourceId).toBe(doomed);
    expect((await t.call('GET', `/api/projects/${pid}/sources`, { cookie: ann })).json.sources.map((s: { id: string }) => s.id)).not.toContain(doomed);
  });

  it('includes the library in the account export, and deleting the account removes its documents', async () => {
    expect((await t.call('GET', '/api/me/export', { cookie: ann })).json.sources.length).toBeGreaterThan(3);
    const owner = (await t.call('GET', '/api/me', { cookie: ann })).json.user.id;
    const dir = path.join(t.dataDir, 'sources', owner);
    expect(fs.existsSync(dir)).toBe(true);
    const del = await t.call('POST', '/api/auth/delete-user', { cookie: ann, body: { password: 'correct horse battery' } });
    expect(del.status).toBe(200);
    expect(fs.existsSync(dir)).toBe(false);
    expect(t.sql('select count(*) from source where owner_id = ?', owner)).toBe(0);
  });
});

describe('migrations', () => {
  it('can run twice: the second run changes nothing', async () => {
    const t = await setup();
    const again = await t.migrate();
    expect(again).toEqual({ auth: [], app: [] });
  });
});

describe('errors', () => {
  it('answers { error, code }, with the same sentences as before', async () => {
    const t = await setup();
    const { cookie } = await t.signUp('ann@example.com', 'Ann');
    const bad = await t.request('/api/projects', { method: 'POST', headers: { origin: APP, cookie, 'content-type': 'application/json' }, body: '{bad' });
    expect(bad.status).toBe(400);
    expect(await bad.json()).toEqual({ error: 'The request is not valid JSON.', code: 'INVALID_JSON' });
    expect((await t.call('GET', '/api/nope')).json).toEqual({ error: 'Not found.', code: 'NOT_FOUND' });
    expect((await t.call('GET', '/api/projects')).json).toEqual({ error: 'Sign in first.', code: 'SIGN_IN_REQUIRED' });
    expect((await t.call('POST', '/api/projects', { cookie, body: [] })).json.code).toBe('INVALID_REQUEST');
    const tooMany = await t.call('POST', '/api/projects/x/ops', { cookie, body: { ops: [] } });
    expect(tooMany.json).toEqual({ error: 'No changes sent.', code: 'INVALID_REQUEST' });
    const cross = await t.call('POST', '/api/projects', { cookie, body: { title: 'x' }, headers: { origin: 'https://evil.example' } });
    expect(cross.json).toEqual({ error: 'Cross-site request refused.', code: 'CROSS_SITE' });
  });

  it('sends the security headers on every response, and no X-Powered-By', async () => {
    const t = await setup();
    for (const url of ['/api/health', '/api/nope', '/api/auth/get-session']) {
      const res = await t.request(url);
      expect(res.headers.get('x-content-type-options')).toBe('nosniff');
      expect(res.headers.get('x-frame-options')).toBe('DENY');
      expect(res.headers.get('referrer-policy')).toBe('strict-origin-when-cross-origin');
      expect(res.headers.get('x-powered-by')).toBeNull();
    }
  });

  it('streams live events: the version first, then changes', async () => {
    const t = await setup();
    const { cookie } = await t.signUp('ann@example.com', 'Ann');
    const pid = (await t.call('POST', '/api/projects', { cookie, body: { title: 'Live' } })).json.project.id;
    expect((await t.request(`/api/projects/${pid}/events`)).status).toBe(404);
    const controller = new AbortController();
    const res = await t.request(`/api/projects/${pid}/events`, { headers: { cookie }, signal: controller.signal });
    expect(res.headers.get('content-type')).toMatch(/^text\/event-stream/);
    expect(res.headers.get('x-accel-buffering')).toBe('no');
    const reader = res.body!.getReader();
    const decoder = new TextDecoder();
    let text = '';
    const until = async (needle: string) => {
      while (!text.includes(needle)) text += decoder.decode((await reader.read()).value);
    };
    await until('data: {"type":"version","version":0}');
    await t.call('PATCH', `/api/projects/${pid}`, { cookie, body: { title: 'Renamed' } });
    await until('event: meta');
    controller.abort();
  });
});
