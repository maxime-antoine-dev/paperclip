// End-to-end tests of the HTTP API against an in-memory database: accounts, projects, the
// change log, link sharing and email invitations.

import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import { beforeAll, describe, expect, it } from 'vitest';
import { createContext } from '../src/server/context.ts';
import { loadConfig } from '../src/server/config.ts';
import { migrate } from '../src/server/migrations.ts';
import { applyOp, type LoggedOp } from '../src/shared/ops.ts';
import type { Board } from '../src/shared/model.ts';

const APP = 'http://localhost:5173';

async function setup(env: Record<string, string> = {}) {
  const dataDir = fs.mkdtempSync(path.join(os.tmpdir(), 'paperclip-test-'));
  const config = loadConfig({ DATA_DIR: dataDir, APP_URL: APP, AUTH_SECRET: 'test-secret-test-secret-test-secret', ...env });
  const ctx = createContext({ config, dbFile: ':memory:', testing: true });
  await migrate(ctx.db, ctx.authOptions);

  async function call(method: string, url: string, opts: { body?: unknown; cookie?: string; headers?: Record<string, string> } = {}) {
    const res = await ctx.app.request(`${APP}${url}`, {
      method,
      headers: { origin: APP, 'content-type': 'application/json', ...(opts.cookie ? { cookie: opts.cookie } : {}), ...opts.headers },
      body: opts.body === undefined ? undefined : JSON.stringify(opts.body),
    });
    const text = await res.text();
    let json: any = null;
    try { json = JSON.parse(text); } catch { /* not JSON */ }
    return { status: res.status, json, res };
  }

  async function signUp(email: string, name = email.split('@')[0]) {
    const res = await ctx.app.request(`${APP}/api/auth/sign-up/email`, {
      method: 'POST',
      headers: { origin: APP, 'content-type': 'application/json' },
      body: JSON.stringify({ email, password: 'correct horse battery', name }),
    });
    if (res.status !== 200) return { status: res.status, cookie: '', body: await res.json().catch(() => null) };
    return { status: 200, cookie: res.headers.getSetCookie().map((c) => c.split(';')[0]).join('; '), body: null };
  }

  return { ctx, call, signUp };
}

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
    const mail = t.ctx.mailer.sent.at(-1)!;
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
    const up = await t.ctx.app.request(`${APP}/api/projects/${pid}/files`, { method: 'POST', headers: { origin: APP, cookie: ann }, body: form });
    expect(up.status).toBe(201);
    const { id } = await up.json();
    const got = await t.ctx.app.request(`${APP}/api/projects/${pid}/files/${id}`, { headers: { cookie: ann } });
    expect(got.headers.get('content-type')).toBe('image/png');
    expect(Buffer.from(await got.arrayBuffer())).toEqual(png);
    expect((await t.ctx.app.request(`${APP}/api/projects/${pid}/files/${id}`, { headers: { cookie: eve } })).status).toBe(404);

    const svg = new FormData();
    svg.append('file', new File(['<svg/>'], 'x.svg', { type: 'image/svg+xml' }));
    expect((await t.ctx.app.request(`${APP}/api/projects/${pid}/files`, { method: 'POST', headers: { origin: APP, cookie: ann }, body: svg })).status).toBe(415);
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
