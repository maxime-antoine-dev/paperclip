// End-to-end test of the MCP connector (lot 3): an AI app registers, the person signs in
// and agrees, the app gets a token bound to /api/mcp, uses the tools as the person, and
// loses access the moment it is disconnected.

import crypto from 'node:crypto';
import { Client, StreamableHTTPClientTransport } from '@modelcontextprotocol/client';
import { beforeAll, describe, expect, it } from 'vitest';
import { ApiError } from '../src/common/api-error';
import { PublicFetch, type FetchedFile } from '../src/common/fetch/public-fetch';
import { LiveEventsService } from '../src/live-events/live-events.service';
import { SourceTextService } from '../src/sources/text/source-text.service';
import { APP, setup } from './harness';
import { pdfOf } from './pdf';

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
    expect((await mcp.listTools()).tools.map((x) => x.name)).toEqual([
      'list_projects', 'read_board', 'search_library', 'read_source', 'change_board', 'add_source', 'create_project',
      'read_piece', 'list_prompts', 'writing_brief', 'search_boards', 'list_requests', 'finish_request', 'read_comments', 'add_comment', 'resolve_comment', 'rename_project', 'add_image', 'add_dataset', 'read_dataset', 'read_layout', 'set_layout', 'make_chart',
    ]);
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

  it('renames a project, puts pictures and tables in from a file or a link, and draws charts (lot 25)', async () => {
    // No network in the tests: the links an app gives are answered here.
    const PNG = Buffer.from('iVBORw0KGgoAAAANSUhEUgAAAAEAAAABCAYAAAAfFcSJAAAADUlEQVR42mNk+M9QDwADhgGAWjR9awAAAABJRU5ErkJggg==', 'base64');
    const files: Record<string, FetchedFile> = {
      'https://files.example/upload/abc': { data: PNG, mime: 'application/octet-stream', name: 'abc' },
      'https://files.example/page.png': { data: Buffer.from('<!doctype html><p>Not found</p>'), mime: 'image/png', name: 'page.png' },
      'https://data.example/players.csv': { data: Buffer.from('Year;Women;Men\n2001;5,5;94,5\n2026;11,2;88,8\n'), mime: 'text/plain', name: 'players.csv' },
    };
    const asked: string[] = [];
    t.get(PublicFetch).get = (link: string) => {
      asked.push(link);
      const f = files[link];
      return f ? Promise.resolve(f) : Promise.reject(new ApiError('INVALID_REQUEST', 'That link answered 404, not the file.'));
    };
    const ok = async (name: string, args: Record<string, unknown>) => {
      const r = await mcp.callTool({ name, arguments: args });
      expect(r.isError, `${name}: ${text(r)}`).toBeFalsy();
      return text(r);
    };
    const refused = async (name: string, args: Record<string, unknown>) => {
      const r = await mcp.callTool({ name, arguments: args });
      expect(r.isError, `${name} should be refused`).toBe(true);
      return text(r);
    };
    const capsule = async (pid: string, id: string) => (await t.call('GET', `/api/projects/${pid}`, { cookie: ann })).json.board.capsules.find((c: any) => c.id === id);

    // ChatGPT's file inputs: the tool says which argument takes a file of the conversation.
    const tools = (await mcp.listTools()).tools;
    expect(tools.find((x) => x.name === 'add_image')?._meta).toEqual({ 'openai/fileParams': ['file'] });
    expect(tools.find((x) => x.name === 'make_chart')?.description).toContain('"kind": "line"');

    const pid = /id (\S+)\./.exec(await ok('create_project', { title: 'Chess' }))![1];
    expect(await ok('rename_project', { projectId: pid, title: '  The gender gap in chess ' })).toBe(`Renamed to “The gender gap in chess”. See it in paperclip: ${APP}/p/${pid}`);
    expect((await t.call('GET', '/api/projects', { cookie: ann })).json.projects.find((p: any) => p.id === pid).title).toBe('The gender gap in chess');
    await ok('change_board', { projectId: pid, changes: [{ op: 'addCapsule', capsule: { id: 'c-share', title: 'Share of women', type: 'figure' } }] });

    // A picture from the conversation: fetched, its type read from its bytes, credited to the app.
    await ok('add_image', { projectId: pid, capsuleId: 'c-share', file: { download_url: 'https://files.example/upload/abc', file_id: 'file_1', file_name: 'share.png' } });
    const pictured = await capsule(pid, 'c-share');
    expect(pictured.image).toMatch(/^file:/);
    expect(pictured.history.at(-1).by).toEqual({ kind: 'ai', id: `app:${clientId}`, name: 'Test AI' });
    expect(t.sql('select name from upload where id = ?', pictured.image.slice(5))).toBe('share.png');
    expect(t.sql('select mime from upload where id = ?', pictured.image.slice(5))).toBe('image/png');
    // What only says it is a picture is not one; a capsule that is not there is never fetched for.
    expect(await refused('add_image', { projectId: pid, capsuleId: 'c-share', fileUrl: 'https://files.example/page.png' })).toMatch(/not a PNG, JPEG/);
    asked.length = 0;
    expect(await refused('add_image', { projectId: pid, capsuleId: 'c-nope', fileUrl: 'https://files.example/upload/abc' })).toMatch(/not on this board/);
    expect(asked).toEqual([]);
    expect(await refused('add_image', { projectId: pid, capsuleId: 'c-share' })).toMatch(/Give the image/);
    expect(await refused('add_image', { projectId: pid, capsuleId: 'c-share', fileUrl: 'https://files.example/gone.png' })).toContain('answered 404');
    expect((await capsule(pid, 'c-share')).image).toBe(pictured.image);
    // A capsule deleted while its picture downloads: the picture is not kept, and counts for nothing.
    await ok('change_board', { projectId: pid, changes: [{ op: 'addCapsule', capsule: { id: 'c-gone', title: 'Soon gone' } }] });
    const uploads = t.sql('select count(*) from upload where project_id = ?', pid);
    files['https://files.example/slow.png'] = { data: PNG, mime: 'image/png', name: 'slow.png' };
    const fetchFor = t.get(PublicFetch).get;
    t.get(PublicFetch).get = async (link: string, max: number, account: string) => {
      const { version } = (await t.call('GET', `/api/projects/${pid}`, { cookie: ann })).json;
      await t.call('POST', `/api/projects/${pid}/ops`, { cookie: ann, body: { since: version, ops: [{ id: 'op-gone', op: { op: 'deleteCapsule', id: 'c-gone' } }] } });
      return fetchFor(link, max, account);
    };
    expect(await refused('add_image', { projectId: pid, capsuleId: 'c-gone', fileUrl: 'https://files.example/slow.png' })).toMatch(/Nothing was changed/);
    expect(t.sql('select count(*) from upload where project_id = ?', pid)).toBe(uploads);
    t.get(PublicFetch).get = fetchFor;

    // A table from a link: read before it is stored (semicolons, decimal commas), answered as columns.
    const fromLink = await ok('add_dataset', { fileUrl: 'https://data.example/players.csv', title: 'Players by sex', publishedIn: 'FIDE', year: 2026 });
    const sid = /id (\S+?):/.exec(fromLink)![1];
    expect(fromLink).toContain('"Women" (number)');
    expect(fromLink).toContain('semicolons, "," as the decimal mark');
    const library = (await t.call('GET', '/api/sources', { cookie: ann })).json.sources;
    expect(library.find((x: any) => x.id === sid)).toMatchObject({ kind: 'statistics', title: 'Players by sex', publishedIn: 'FIDE', file: { name: 'players.csv', mime: 'text/csv' } });
    // A table written in the call; one that cannot be read leaves nothing in the library.
    const fromText = await ok('add_dataset', { text: 'Country,Players\nIndia,300\nFrance,120\nGeorgia,60\n', title: 'Players by country' });
    const sid2 = /id (\S+?):/.exec(fromText)![1];
    expect(fromText).toContain('"Players" (number)');
    expect(await refused('add_dataset', { text: '{"rows": [1, 2', title: 'Broken' })).toMatch(/The table cannot be read/);
    expect(await refused('add_dataset', { title: 'Nothing' })).toMatch(/Give the table/);
    expect((await t.call('GET', '/api/sources', { cookie: ann })).json.sources.length).toBe(library.length + 1);
    expect(await ok('read_dataset', { sourceId: sid })).toContain('“Players by sex” (players.csv)');

    // A chart that names a column the table lacks is refused with the columns there are.
    const wrong = await refused('make_chart', { projectId: pid, capsuleId: 'c-share', sourceId: sid, chart: { kind: 'line', x: 'Year', y: ['Woman'] } });
    expect(wrong).toContain('There is no column “Woman”');
    expect(wrong).toContain('"Year" (number), "Women" (number), "Men" (number)');
    expect(await refused('make_chart', { projectId: pid, capsuleId: 'c-share', sourceId: sid2, chart: { kind: 'bar', x: 'Country', y: ['Players'], steps: [{ do: 'sort', column: 'Rank' }] } }))
      .toMatch(/Step 1:/);
    await ok('make_chart', { projectId: pid, capsuleId: 'c-share', sourceId: sid, chart: { kind: 'line', x: 'Year', y: ['Women', 'Men'], title: 'Share of players by sex' } });
    const charted = await capsule(pid, 'c-share');
    expect(charted).toMatchObject({ sourceId: sid, chart: { kind: 'line', x: 'Year', y: ['Women', 'Men'], title: 'Share of players by sex' } });
    expect(charted.history.at(-1).by.name).toBe('Test AI');
    // The app can check its work: the outline marks the picture and the chart, a full read gives both.
    expect(await ok('read_board', { projectId: pid })).toContain('- c-share [Own graph or table · Not started · line chart of Women, Men · picture] Share of women');
    // The capsules are the first block, JSON; the link to them the second (lot 30).
    const inFull = (await mcp.callTool({ name: 'read_board', arguments: { projectId: pid, capsuleIds: ['c-share'] } })) as { content: { text: string }[] };
    expect(inFull.content[1].text).toBe(`See it in paperclip: ${APP}/p/${pid}?capsule=c-share`);
    const full = JSON.parse(inFull.content[0].text)[0];
    expect(full.picture).toBe(`uploaded (${charted.image})`);
    expect(full.chart).toMatchObject({ kind: 'line', x: 'Year', y: ['Women', 'Men'], title: 'Share of players by sex' });
    // Steps run before the check: a table sorted then cut is drawn.
    await ok('change_board', { projectId: pid, changes: [{ op: 'addCapsule', capsule: { id: 'c-countries', title: 'Where women play', type: 'figure' } }] });
    await ok('make_chart', { projectId: pid, capsuleId: 'c-countries', sourceId: sid2, chart: { kind: 'bar', x: 'Country', y: ['Players'], steps: [{ do: 'sort', column: 'Players', desc: true }, { do: 'top', n: 2 }] } });

    // Lot 26: the layout, read whole and changed a part at a time, credited to the app.
    const read = JSON.parse(await ok('read_layout', { projectId: pid }));
    expect(read.layout.styles.h1).toMatchObject({ font: 'instrument-sans', bold: true });
    expect(read.fonts.map((f: any) => f.id)).toContain('source-serif-4');
    expect(read.textTypes.map((k: any) => k.id)).toEqual(['title', 'subtitle', 'authors', 'affiliation', 'abstract', 'h1', 'h2', 'h3', 'body', 'quote', 'list', 'caption', 'note', 'references', 'header', 'footer']);
    expect(await ok('set_layout', { projectId: pid, layout: { styles: { h1: { font: 'source-serif-4', size: 20, color: '#1F3A5F' } }, page: { numbers: { place: 'bottom-right' }, contents: { show: true } } } }))
      .toContain('Change the writing settings: layout (heading 1), layout (page numbers), layout (table of contents)');
    const after = JSON.parse(await ok('read_layout', { projectId: pid })).layout;
    expect(after.styles.h1).toMatchObject({ font: 'source-serif-4', size: 20, color: '#1f3a5f', bold: true });
    expect(after.page).toMatchObject({ numbers: { place: 'bottom-right', show: true }, contents: { show: true } });
    expect(await refused('set_layout', { projectId: pid, layout: { styles: { h1: { font: 'Comic Sans' } } } })).toMatch(/Change 1: The h1 font is one of the fonts listed/);
    expect(await refused('set_layout', { projectId: pid, layout: { page: { numbers: { from: 0 } } } })).toMatch(/first numbered page is a number from 1 to 999/);
    const board = (await t.call('GET', `/api/projects/${pid}`, { cookie: ann })).json.board;
    expect(board.writing.layout).toEqual({ styles: { h1: { font: 'source-serif-4', size: 20, color: '#1f3a5f' } }, page: { numbers: { place: 'bottom-right' }, contents: { show: true } } });

    // Someone else's table, or a source without one, is not read.
    const bobs = (await t.call('POST', '/api/sources', { cookie: bob, body: { source: { title: 'Bob’s data', kind: 'statistics' } } })).json.source.id;
    expect(await refused('read_dataset', { sourceId: bobs })).toMatch(/not in your library/);
    const book = /id (\S+)\./.exec(await ok('add_source', { title: 'Birth of the Chess Queen', authors: ['Yalom, Marilyn'], year: 2004 }))![1];
    expect(await refused('read_dataset', { sourceId: book })).toMatch(/holds no table/);
  });

  it('gives an app the piece\'s settings, the piece as a text, the person\'s prompts as briefs, and the search (lot 32)', async () => {
    const pid = (await t.call('POST', '/api/projects', { cookie: ann, body: { title: 'Briefs', template: 'article' } })).json.project.id;
    const start = (await t.call('GET', `/api/projects/${pid}`, { cookie: ann })).json.version;
    await t.call('POST', `/api/projects/${pid}/ops`, { cookie: ann, body: { since: start, ops: [
      { id: 'b-1', op: { op: 'updateWriting', patch: { style: 'Short sentences.', length: 2000 } } },
      { id: 'b-2', op: { op: 'addCapsule', capsule: { id: 'c-open', title: 'The opening', topic: 'hook', text: 'Few women play chess^[FIDE, 2024.].' } } },
      { id: 'b-3', op: { op: 'addCapsule', capsule: { id: 'c-why', title: 'Why so few', topic: 'context', detail: 'Clubs, role models, dropout at 12.' } } },
    ] } });
    const head = text(await mcp.callTool({ name: 'read_board', arguments: { projectId: pid } }));
    expect(head).toContain('The piece: article or essay, written in English, citations as notes; 4 words written of about 2000 aimed at. Style notes: Short sentences.');

    const piece = text(await mcp.callTool({ name: 'read_piece', arguments: { projectId: pid } }));
    expect(piece).toContain('# Briefs\n\n## The hook\n\n<!-- capsule c-open -->\n\nFew women play chess[^1].');
    expect(piece).toContain('[^1]: FIDE, 2024.');
    expect(text(await mcp.callTool({ name: 'read_piece', arguments: { projectId: pid, topicId: 'context' } }))).not.toContain('chess');

    const custom = (await t.call('POST', '/api/prompts', { cookie: ann, body: { name: 'Punchier', body: 'Make it punchier.', scope: ['block'], answers: 'text' } })).json.prompt;
    const prompts = JSON.parse(text(await mcp.callTool({ name: 'list_prompts', arguments: { projectId: pid } })));
    expect(prompts.map((p: any) => p.id)).toEqual(expect.arrayContaining(['draft', 'check-sources', custom.id]));
    expect(prompts.find((p: any) => p.id === custom.id)).toMatchObject({ name: 'Punchier', runsOn: ['block'], answers: 'text', whose: 'the person' });

    const brief = text(await mcp.callTool({ name: 'writing_brief', arguments: { projectId: pid, promptId: 'draft', topicId: 'context', ask: 'Mention the dropout age.' } }));
    expect(brief).toContain('# Draft, on the section “Context”');
    expect(brief).toContain('[c-why] Why so few');
    expect(brief).toContain('The writer adds:\n<<<\nMention the dropout age.\n>>>');
    expect(brief).toContain('{"op": "updateCapsule", "id": "<capsule id>", "patch": {"text": "…"}}');
    const wrong = await mcp.callTool({ name: 'writing_brief', arguments: { projectId: pid, promptId: custom.id, topicId: 'context' } });
    expect(text(wrong)).toBe('“Punchier” runs on a block (capsuleId).');
    expect(text(await mcp.callTool({ name: 'writing_brief', arguments: { projectId: pid, promptId: custom.id, capsuleId: 'c-open' } }))).toContain('Make it punchier.');

    const found = JSON.parse(text(await mcp.callTool({ name: 'search_boards', arguments: { query: 'dropout' } })));
    expect(found).toEqual([expect.objectContaining({ projectId: pid, capsuleId: 'c-why', link: `${APP}/p/${pid}?capsule=c-why` })]);
  });

  it('answers the requests left on capsules, and reads and writes comments credited to the app (lot 31)', async () => {
    const pid = (await t.call('POST', '/api/projects', { cookie: ann, body: { title: 'Requests', template: 'article' } })).json.project.id;
    const start = (await t.call('GET', `/api/projects/${pid}`, { cookie: ann })).json.version;
    await t.call('POST', `/api/projects/${pid}/ops`, { cookie: ann, body: { since: start, ops: [
      { id: 'r-1', op: { op: 'addCapsule', capsule: { id: 'c-ask', title: 'Women in chess clubs', topic: 'context', aiRequest: 'waiting', ask: 'Find a source with the share of women in French clubs.' } } },
      { id: 'r-2', op: { op: 'addCapsule', capsule: { id: 'c-quiet', title: 'Nothing asked', topic: 'context' } } },
    ] } });
    const listed = text(await mcp.callTool({ name: 'list_requests', arguments: {} }));
    expect(JSON.parse(listed)).toEqual([{ projectId: pid, project: 'Requests', capsuleId: 'c-ask', title: 'Women in chess clubs', kind: 'Idea or question', topic: 'Context', ask: 'Find a source with the share of women in French clubs.' }]);
    expect(text(await mcp.callTool({ name: 'read_board', arguments: { projectId: pid } }))).toContain('request for the AI: Find a source with the share');

    const finished = await mcp.callTool({ name: 'finish_request', arguments: { projectId: pid, capsuleId: 'c-ask', reply: 'Added the FFE 2023 report as its source.' } });
    expect(finished.isError).toBeFalsy();
    expect(text(finished)).toContain(`See it in paperclip: ${APP}/p/${pid}?capsule=c-ask`);
    const board = (await t.call('GET', `/api/projects/${pid}`, { cookie: ann })).json.board;
    expect(board.capsules.find((c: any) => c.id === 'c-ask')).toMatchObject({ aiRequest: 'done', ask: 'Find a source with the share of women in French clubs.' });
    expect(text(await mcp.callTool({ name: 'list_requests', arguments: {} }))).toBe('No request is waiting.');
    const again = await mcp.callTool({ name: 'finish_request', arguments: { projectId: pid, capsuleId: 'c-quiet', reply: 'Done.' } });
    expect(again.isError).toBe(true);
    expect(text(again)).toMatch(/no request waiting/);

    expect((await mcp.callTool({ name: 'add_comment', arguments: { projectId: pid, capsuleId: 'c-quiet', body: 'This needs a date.' } })).isError).toBeFalsy();
    const comments = (await t.call('GET', `/api/projects/${pid}/comments`, { cookie: ann })).json.comments;
    expect(comments.map((c: any) => [c.capsuleId, c.author.name, c.via, c.body])).toEqual([
      ['c-ask', 'Ann', 'Test AI', 'Added the FFE 2023 report as its source.'],
      ['c-quiet', 'Ann', 'Test AI', 'This needs a date.'],
    ]);
    const read = JSON.parse(text(await mcp.callTool({ name: 'read_comments', arguments: { projectId: pid, capsuleId: 'c-quiet' } })));
    expect(read).toMatchObject([{ capsuleId: 'c-quiet', author: 'Ann', via: 'Test AI', body: 'This needs a date.', resolved: false }]);
    expect((await mcp.callTool({ name: 'resolve_comment', arguments: { projectId: pid, commentId: read[0].id } })).isError).toBeFalsy();
    expect(text(await mcp.callTool({ name: 'read_comments', arguments: { projectId: pid, capsuleId: 'c-quiet' } }))).toBe('No open comment on this capsule.');
    expect(JSON.parse(text(await mcp.callTool({ name: 'read_comments', arguments: { projectId: pid, resolved: true } })))).toHaveLength(2);
  });

  it('says where to see a change and what it leaves to put right, shows the app on the board, and the person undoes it (lot 30)', async () => {
    const pid = /id (\S+)\./.exec(text(await mcp.callTool({ name: 'create_project', arguments: { title: 'Trust', template: 'article' } })))![1];
    const added = text(await mcp.callTool({ name: 'change_board', arguments: { projectId: pid, changes: [
      { op: 'addCapsule', capsule: { id: 'c-done', title: 'Done already?', topic: 'hook', status: 'written' } },
      { op: 'addCapsule', capsule: { id: 'c-keep', title: 'The app’s title', topic: 'context', detail: 'From the app.' } },
      { op: 'updateTopic', id: 'hook', patch: { blurb: 'Rewritten by the app.' } },
    ] } }));
    expect(added).toContain('To put right (nothing was refused for it; tell the person if you leave it):\n- “Done already?” (c-done) is marked written but has no text');
    expect(added).toContain(`See it in paperclip: ${APP}/p/${pid}`);
    expect(t.get(LiveEventsService).people(pid)).toEqual([{ id: `app:${clientId}`, name: 'Test AI', capsuleId: null, view: 'board', app: true }]);
    expect(text(await mcp.callTool({ name: 'read_board', arguments: { projectId: pid } }))).toContain('warning: marked written, no text');
    expect(text(await mcp.callTool({ name: 'read_board', arguments: { projectId: pid, capsuleIds: ['c-keep'] } }))).toContain(`${APP}/p/${pid}?capsule=c-keep`);

    // Ann changes what the app wrote on one capsule: that stays when she undoes the app's call.
    const start = (await t.call('GET', `/api/projects/${pid}`, { cookie: ann })).json.version;
    expect((await t.call('POST', `/api/projects/${pid}/ops`, { cookie: ann, body: { since: start, ops: [{ id: 'ann-1', op: { op: 'updateCapsule', id: 'c-keep', patch: { title: 'Ann’s title' } } }] } })).status).toBe(200);
    const items = (await t.call('GET', `/api/projects/${pid}/activity`, { cookie: ann })).json.items;
    const line = items.find((it: any) => it.who.ai && it.undo.length);
    expect(line.undo).toHaveLength(1);
    expect(items.find((it: any) => !it.who.ai).undo).toEqual([]);

    expect((await t.call('POST', `/api/projects/${pid}/app-runs/undo`, { cookie: bob, body: { runs: line.undo } })).status).toBe(404);
    const undone = await t.call('POST', `/api/projects/${pid}/app-runs/undo`, { cookie: ann, body: { runs: line.undo } });
    expect(undone.json).toEqual({ undone: 2, kept: 1 });
    const board = (await t.call('GET', `/api/projects/${pid}`, { cookie: ann })).json.board;
    expect(board.capsules.some((c: any) => c.id === 'c-done')).toBe(false);
    expect(board.capsules.find((c: any) => c.id === 'c-keep').title).toBe('Ann’s title');
    expect(board.topics.find((x: any) => x.id === 'hook').blurb).toBe('The opening: a scene, a quote, a number.');
    // Once only; and the line no longer offers it.
    expect((await t.call('POST', `/api/projects/${pid}/app-runs/undo`, { cookie: ann, body: { runs: line.undo } })).json.code).toBe('NOT_FOUND');
    expect((await t.call('GET', `/api/projects/${pid}/activity`, { cookie: ann })).json.items.every((it: any) => !it.undo.length)).toBe(true);
  });

  it('reads a source\'s document page by page, finds words in it, and searches inside documents (lot 33)', async () => {
    const upload = async (cookie: string, pages: string[], note: string) => {
      const body = new FormData();
      body.append('file', new File([new Uint8Array(pdfOf(pages))], 'report.pdf', { type: 'application/pdf' }));
      body.append('source', JSON.stringify({ title: 'FFE yearly report', note }));
      const res = await t.request('/api/sources', { method: 'POST', headers: { origin: APP, cookie }, body });
      return ((await res.json()) as { source: { id: string } }).source.id;
    };
    const sid = await upload(ann, ['Chess clubs in France', 'Women were 17 percent of licensed players'], 'Ann reads it closely.');
    await t.get(SourceTextService).idle();

    const found = text(await mcp.callTool({ name: 'search_library', arguments: { query: 'licensed women' } }));
    expect(found).toContain(`Inside the documents (the words found between « and »; read_source reads more):\n- FFE yearly report (source ${sid}), p. 2: «Women» were 17 percent of «licensed» players`);
    const first = text(await mcp.callTool({ name: 'read_source', arguments: { sourceId: sid } }));
    expect(first).toContain('Its document has 2 pages of text. To cite one on a capsule, give the capsule the locator "p. N".');
    expect(first).toContain('The person\'s note: Ann reads it closely.');
    expect(first).toContain('--- p. 1 ---\nChess clubs in France\n\n--- p. 2 ---\nWomen were 17 percent');
    const two = text(await mcp.callTool({ name: 'read_source', arguments: { sourceId: sid, pages: '2' } }));
    expect(two).toContain('--- p. 2 ---');
    expect(two).not.toContain('--- p. 1 ---');
    expect(text(await mcp.callTool({ name: 'read_source', arguments: { sourceId: sid, find: 'percent' } }))).toContain('- p. 2: Women were 17 «percent» of licensed players');

    // Bob's source: not Ann's, unless a project she is in cites it, and then without his note.
    const bobs = await upload(bob, ['Bob only'], 'Bob’s private note.');
    expect((await mcp.callTool({ name: 'read_source', arguments: { sourceId: bobs } })).isError).toBe(true);
    const pid = (await t.call('POST', '/api/projects', { cookie: bob, body: { title: 'Shared', template: 'article' } })).json.project.id;
    const link = await t.call('PUT', `/api/projects/${pid}/link`, { cookie: bob, body: { role: 'viewer' } });
    await t.call('POST', `/api/share/${link.json.link.token}/join`, { cookie: ann });
    await t.call('POST', `/api/projects/${pid}/ops`, { cookie: bob, body: { since: 0, ops: [{ id: 's-1', op: { op: 'addCapsule', capsule: { id: 'c-bob', title: 'Bob cites', topic: 'context', sourceId: bobs } } }] } });
    const shared = text(await mcp.callTool({ name: 'read_source', arguments: { sourceId: bobs, projectId: pid } }));
    expect(shared).toContain('Bob only');
    expect(shared).not.toContain('private note');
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
