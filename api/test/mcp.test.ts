// End-to-end test of the MCP connector (lot 3): an AI app registers, the person signs in
// and agrees, the app gets a token bound to /api/mcp, uses the tools as the person, and
// loses access the moment it is disconnected.

import crypto from 'node:crypto';
import { Client, StreamableHTTPClientTransport } from '@modelcontextprotocol/client';
import { beforeAll, describe, expect, it } from 'vitest';
import { APP, setup } from './harness';

const REDIRECT = 'https://ai.example/api/mcp/auth_callback';
const RESOURCE = `${APP}/api/mcp`;

describe('MCP connector', () => {
  let t: Awaited<ReturnType<typeof setup>>;
  let ann = '';
  let bob = '';
  let clientId = '';
  let token = '';
  let refresh = '';
  let mcp: Client;

  /** Where Better Auth sends the browser next: a redirect, or its JSON form for fetch. */
  async function next(res: Response): Promise<URL> {
    const to = res.headers.get('location') ?? ((await res.json()) as { url: string }).url;
    return new URL(to, APP);
  }

  async function connect(bearer: string) {
    const c = new Client({ name: 'test', version: '1' });
    await c.connect(new StreamableHTTPClientTransport(new URL(`${t.base}/api/mcp`), { requestInit: { headers: { authorization: `Bearer ${bearer}` } } }));
    return c;
  }

  const text = (r: any): string => r.content.map((c: { text: string }) => c.text).join('\n');

  beforeAll(async () => {
    t = await setup();
    ann = (await t.signUp('ann@example.com', 'Ann')).cookie;
    bob = (await t.signUp('bob@example.com', 'Bob')).cookie;
  });

  it('tells an app without a token where to sign in', async () => {
    const r = await t.request('/api/mcp', { method: 'POST', headers: { 'content-type': 'application/json' }, body: JSON.stringify({ jsonrpc: '2.0', id: 1, method: 'tools/list' }) });
    expect(r.status).toBe(401);
    expect(r.headers.get('www-authenticate')).toContain(`resource_metadata="${APP}/.well-known/oauth-protected-resource/api/mcp"`);
    const meta = await (await t.request('/.well-known/oauth-protected-resource/api/mcp')).json();
    expect(meta).toMatchObject({ resource: RESOURCE, authorization_servers: [`${APP}/api/auth`] });
    const as = await (await t.request('/.well-known/oauth-authorization-server/api/auth')).json();
    expect(as).toMatchObject({ issuer: `${APP}/api/auth`, registration_endpoint: `${APP}/api/auth/oauth2/register`, grant_types_supported: ['authorization_code', 'refresh_token'] });
  });

  it('registers an app, asks the person, and gives the app a token for /api/mcp', async () => {
    const reg = await t.request('/api/auth/oauth2/register', {
      method: 'POST', headers: { 'content-type': 'application/json' },
      body: JSON.stringify({ client_name: 'Test AI', redirect_uris: [REDIRECT], token_endpoint_auth_method: 'none', grant_types: ['authorization_code', 'refresh_token'], response_types: ['code'] }),
    });
    expect(reg.status).toBe(201);
    clientId = ((await reg.json()) as { client_id: string }).client_id;

    const verifier = crypto.randomBytes(32).toString('base64url');
    const q = new URLSearchParams({
      response_type: 'code', client_id: clientId, redirect_uri: REDIRECT, scope: 'openid profile email offline_access', state: 's1',
      code_challenge: crypto.createHash('sha256').update(verifier).digest('base64url'), code_challenge_method: 'S256', resource: RESOURCE,
    });
    // Signed out: to the sign-in page, with the request signed in the address.
    const login = await next(await t.request(`/api/auth/oauth2/authorize?${q}`, { redirect: 'manual' }));
    expect(login.pathname).toBe('/signin');
    expect(login.searchParams.get('sig')).toBeTruthy();
    // Signed in: to the consent page.
    const consent = await next(await t.request(`/api/auth/oauth2/authorize?${q}`, { redirect: 'manual', headers: { cookie: ann } }));
    expect(consent.pathname).toBe('/consent');
    const agreed = await t.call('POST', '/api/auth/oauth2/consent', { cookie: ann, body: { accept: true, oauth_query: consent.search.slice(1) } });
    const back = new URL(agreed.json.url);
    expect(`${back.origin}${back.pathname}`).toBe(REDIRECT);
    expect(back.searchParams.get('state')).toBe('s1');

    const tok = await t.request('/api/auth/oauth2/token', {
      method: 'POST', headers: { 'content-type': 'application/x-www-form-urlencoded' },
      body: new URLSearchParams({ grant_type: 'authorization_code', code: back.searchParams.get('code')!, redirect_uri: REDIRECT, client_id: clientId, code_verifier: verifier, resource: RESOURCE }),
    });
    const body = (await tok.json()) as { access_token: string; refresh_token: string };
    expect(tok.status).toBe(200);
    token = body.access_token;
    refresh = body.refresh_token;
    const claims = JSON.parse(Buffer.from(token.split('.')[1], 'base64url').toString()) as { aud: string[]; azp: string };
    expect(claims.aud).toContain(RESOURCE);
    expect(claims.azp).toBe(clientId);
  });

  it('lets the app work as the person, credited to the app', async () => {
    mcp = await connect(token);
    expect((await mcp.listTools()).tools.map((x) => x.name)).toEqual(['list_projects', 'read_board', 'search_library', 'change_board', 'add_source', 'create_project']);
    const created = text(await mcp.callTool({ name: 'create_project', arguments: { title: 'Attention', template: 'article' } }));
    const pid = /id (\S+)\./.exec(created)![1];
    expect((await t.call('GET', '/api/projects', { cookie: ann })).json.projects.map((p: any) => p.id)).toEqual([pid]);

    const source = text(await mcp.callTool({ name: 'add_source', arguments: { title: 'Thinking, Fast and Slow', authors: ['Kahneman, Daniel'], year: 2011, isbn: '9780374275631' } }));
    const sid = /id (\S+)\./.exec(source)![1];
    expect(text(await mcp.callTool({ name: 'add_source', arguments: { title: 'TFS', isbn: '978-0-374-27563-1' } }))).toMatch(/^Already in the library/);

    const changed = await mcp.callTool({ name: 'change_board', arguments: { projectId: pid, changes: [{ op: 'addCapsule', capsule: { id: 'c-systems', title: 'System 1 and System 2', type: 'study', topic: 'context', sourceId: sid } }] } });
    expect(changed.isError).toBeFalsy();
    expect(text(changed)).toContain('Add “System 1 and System 2” (study by others) to “Context”');
    const board = (await t.call('GET', `/api/projects/${pid}`, { cookie: ann })).json.board;
    const c = board.capsules.find((x: any) => x.id === 'c-systems');
    expect(c.origin).toEqual({ kind: 'ai', id: `app:${clientId}`, name: 'Test AI' });

    expect(text(await mcp.callTool({ name: 'read_board', arguments: { projectId: pid } }))).toContain('- c-systems [Study by others · Not started] System 1 and System 2 (cites Kahneman, Daniel 2011');
    expect(text(await mcp.callTool({ name: 'list_projects', arguments: {} }))).toContain(pid);
    expect(text(await mcp.callTool({ name: 'search_library', arguments: { query: 'kahneman fast' } }))).toContain(sid);
    expect(text(await mcp.callTool({ name: 'search_library', arguments: { query: 'nothing like it' } }))).not.toContain(sid);
    const wrong = await mcp.callTool({ name: 'change_board', arguments: { projectId: pid, changes: [{ op: 'deleteCapsule', id: 'c-nope' }] } });
    expect(wrong.isError).toBe(true);
    expect(text(wrong)).toMatch(/Nothing was changed:\nChange 1: That capsule no longer exists\. Use a capsule id/);
    // A topic named by its title is read as that topic; an unknown one lists the ids.
    expect(text(await mcp.callTool({ name: 'change_board', arguments: { projectId: pid, changes: [{ op: 'moveCapsule', id: 'c-systems', topic: 'the HOOK', before: null }] } })))
      .toContain('Move “System 1 and System 2” to “The hook”');
    const lost = await mcp.callTool({ name: 'change_board', arguments: { projectId: pid, changes: [{ op: 'moveCapsule', id: 'c-systems', topic: 'nowhere', before: null }] } });
    expect(text(lost)).toContain('The topic ids are: inbox, hook, context');
    // A capsule for a topic that does not exist is refused, not dropped in the inbox.
    const astray = await mcp.callTool({ name: 'change_board', arguments: { projectId: pid, changes: [{ op: 'addCapsule', capsule: { title: 'Lost', topic: 't-nowhere' } }] } });
    expect(astray.isError).toBe(true);
    expect(text(astray)).toMatch(/That topic does not exist\. The topic ids are: inbox, hook/);

    // Bob's project is not Ann's: the app sees only what she can.
    const bobs = (await t.call('POST', '/api/projects', { cookie: bob, body: { title: 'Bob’s' } })).json.project.id;
    const hidden = await mcp.callTool({ name: 'read_board', arguments: { projectId: bobs } });
    expect(hidden.isError).toBe(true);
  });

  it('lists the app in settings, and cuts it off at once when disconnected', async () => {
    const apps = await t.call('GET', '/api/apps', { cookie: ann });
    expect(apps.json).toMatchObject({ mcpUrl: RESOURCE, apps: [{ clientId, name: 'Test AI' }] });
    expect((await t.call('GET', '/api/apps', { cookie: bob })).json.apps).toEqual([]);
    expect((await t.call('DELETE', `/api/apps/${clientId}`, { cookie: bob })).status).toBe(404);
    expect((await t.call('DELETE', `/api/apps/${clientId}`, { cookie: ann })).status).toBe(200);

    await expect(mcp.listTools()).rejects.toThrow(/no longer connected/);
    const again = await t.request('/api/auth/oauth2/token', {
      method: 'POST', headers: { 'content-type': 'application/x-www-form-urlencoded' },
      body: new URLSearchParams({ grant_type: 'refresh_token', refresh_token: refresh, client_id: clientId, resource: RESOURCE }),
    });
    expect(again.status).toBe(400);
  });
});

describe('MCP connector on a server with terms (lot 12)', () => {
  /** Registers an app and walks Ann through sign-in and consent: answers the app's token. */
  async function tokenFor(t: Awaited<ReturnType<typeof setup>>, cookie: string): Promise<string> {
    const reg = await t.request('/api/auth/oauth2/register', {
      method: 'POST', headers: { 'content-type': 'application/json' },
      body: JSON.stringify({ client_name: 'Test AI', redirect_uris: [REDIRECT], token_endpoint_auth_method: 'none', grant_types: ['authorization_code', 'refresh_token'], response_types: ['code'] }),
    });
    const clientId = ((await reg.json()) as { client_id: string }).client_id;
    const verifier = crypto.randomBytes(32).toString('base64url');
    const q = new URLSearchParams({
      response_type: 'code', client_id: clientId, redirect_uri: REDIRECT, scope: 'openid profile email offline_access', state: 's1',
      code_challenge: crypto.createHash('sha256').update(verifier).digest('base64url'), code_challenge_method: 'S256', resource: RESOURCE,
    });
    const asked = await t.request(`/api/auth/oauth2/authorize?${q}`, { redirect: 'manual', headers: { cookie } });
    const consent = new URL(asked.headers.get('location') ?? ((await asked.json()) as { url: string }).url, APP);
    const agreed = await t.call('POST', '/api/auth/oauth2/consent', { cookie, body: { accept: true, oauth_query: consent.search.slice(1) } });
    const tok = await t.request('/api/auth/oauth2/token', {
      method: 'POST', headers: { 'content-type': 'application/x-www-form-urlencoded' },
      body: new URLSearchParams({ grant_type: 'authorization_code', code: new URL(agreed.json.url).searchParams.get('code')!, redirect_uri: REDIRECT, client_id: clientId, code_verifier: verifier, resource: RESOURCE }),
    });
    return ((await tok.json()) as { access_token: string }).access_token;
  }

  it('refuses the app until the person accepted the current terms', async () => {
    const t = await setup({ OPERATOR_NAME: 'Jo Example', OPERATOR_EMAIL: 'jo@example.com' });
    const ann = (await t.signUp('ann@example.com', 'Ann')).cookie;
    const token = await tokenFor(t, ann);
    const call = () => t.request('/api/mcp', {
      method: 'POST',
      headers: { authorization: `Bearer ${token}`, 'content-type': 'application/json', accept: 'application/json, text/event-stream' },
      body: JSON.stringify({ jsonrpc: '2.0', id: 1, method: 'initialize', params: { protocolVersion: '2025-06-18', capabilities: {}, clientInfo: { name: 'test', version: '1' } } }),
    });
    const refused = await call();
    expect(refused.status).toBe(403);
    expect(((await refused.json()) as { error: { message: string } }).error.message).toMatch(/Accept the terms of use/);
    expect((await t.call('POST', '/api/me/terms', { cookie: ann, body: { version: '2026-12' } })).status).toBe(200);
    expect((await call()).status).toBe(200);
  });
});
