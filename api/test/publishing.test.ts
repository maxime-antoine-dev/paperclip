// End-to-end tests of publishing (lot 9): who publishes, what the page holds (escaped, only
// what the charts draw), its headers, republishing at the same address, and taking it down.

import fs from 'node:fs';
import path from 'node:path';
import { beforeAll, describe, expect, it } from 'vitest';
import { APP, setup } from './harness';

const PNG = 'iVBORw0KGgoAAAANSUhEUgAAAAEAAAABCAYAAAAfFcSJAAAADUlEQVR42mP8z8BQDwAEhQGAhKmMIQAAAABJRU5ErkJggg==';

describe('publishing', () => {
  let t: Awaited<ReturnType<typeof setup>>;
  let ann = '';
  let bob = '';
  let pid = '';
  let dataSource = '';
  let n = 0;
  const ops = (cookie: string, list: unknown[]) => t.call('POST', `/api/projects/${pid}/ops`, { cookie, body: { since: 0, ops: list.map((op) => ({ id: `p${n++}`, op })) } });
  // The board's version: a publish names the one its charts were drawn from.
  const version = async () => (await t.call('GET', `/api/projects/${pid}`, { cookie: ann })).json.version as number;
  const put = async (body: Record<string, unknown>, cookie = ann) =>
    t.call('PUT', `/api/projects/${pid}/publication`, { cookie, body: { boardVersion: await version(), ...body } });
  const page = async (url: string) => {
    const res = await t.request(new URL(url).pathname.replace(/^\/a\//, '/api/a/'));
    return { status: res.status, html: await res.text(), res };
  };
  const rents = {
    columns: [{ name: 'city', type: 'category' }, { name: 'rent', type: 'number' }, { name: 'tenant', type: 'text' }],
    rows: [['Lyon', 700, 'Ann Secret'], ['Paris <b>', 1100, 'Bob Secret']],
  };

  beforeAll(async () => {
    t = await setup({ PUBLISHING: 'on' });
    ann = (await t.signUp('ann@example.com', 'Ann')).cookie;
    bob = (await t.signUp('bob@example.com', 'Bob')).cookie;
    pid = (await t.call('POST', '/api/projects', { cookie: ann, body: { title: 'Rents in Lyon' } })).json.project.id;
    const invite = await t.call('POST', `/api/projects/${pid}/invites`, { cookie: ann, body: { email: 'bob@example.com', role: 'editor' } });
    await t.call('POST', `/api/invites/${invite.json.inviteLink.split('/invite/')[1]}/accept`, { cookie: bob });
    const hidden = (await t.call('POST', '/api/sources', { cookie: ann, body: { source: { title: 'Private <diary>', authors: ['Ann'], year: 2020 } } })).json.source.id;
    await t.call('PATCH', `/api/sources/${hidden}`, { cookie: ann, body: { visibility: 'private' } });
    dataSource = (await t.call('POST', '/api/sources', { cookie: ann, body: { source: { title: 'Rent survey', kind: 'dataset', year: 2024 } } })).json.source.id;
    const form = new FormData();
    form.append('file', new File([Buffer.from(PNG, 'base64')], 'dot.png', { type: 'image/png' }));
    const up = await (await t.request(`/api/projects/${pid}/files`, { method: 'POST', headers: { origin: APP, cookie: ann }, body: form })).json();
    const topic = (await t.call('GET', `/api/projects/${pid}`, { cookie: ann })).json.board.topics[1]?.id ?? null;
    const t1 = topic ?? 't-pub';
    if (!topic) await ops(ann, [{ op: 'addTopic', topic: { id: t1, title: 'Findings' } }]);
    const r = await ops(ann, [
      { op: 'addCapsule', capsule: { id: 'c-open', title: 'Opening', topic: t1, text: 'Rents rose *fast* <script>alert(1)</script> in [Lyon](https://example.org/lyon).', sourceId: hidden, locator: 'p. 2' } },
      { op: 'addCapsule', capsule: { id: 'c-chart', title: 'Rents', topic: t1, sourceId: dataSource, chart: { kind: 'bar', x: 'city', y: ['rent'], title: 'Rent by city' } } },
      { op: 'addCapsule', capsule: { id: 'c-pic', title: 'A street', topic: t1, image: `file:${up.id}` } },
      { op: 'addCapsule', capsule: { id: 'c-far', title: 'Elsewhere', topic: t1, image: 'https://example.org/pic.png' } },
    ]);
    expect(r.json.results.every((x: { ok: boolean }) => x.ok)).toBe(true);
  });

  it('says publishing is on, and who may publish', async () => {
    expect((await t.call('GET', '/api/config')).json.publishing).toBe(true);
    const mine = await t.call('GET', `/api/projects/${pid}/publication`, { cookie: ann });
    expect(mine.json).toEqual({ enabled: true, canPublish: true, publication: null, privateSources: [{ id: expect.any(String), title: 'Private <diary>' }] });
    // Members see the status, not the owner's private sources.
    expect((await t.call('GET', `/api/projects/${pid}/publication`, { cookie: bob })).json).toMatchObject({ canPublish: false, privateSources: [] });
    expect((await put({ audience: 'link', charts: [] }, bob)).json.code).toBe('OWNER_ONLY');
    expect((await t.call('PUT', `/api/projects/${pid}/publication`, { body: { audience: 'link', charts: [], boardVersion: 1 } })).status).toBe(401);
  });

  it('refuses what the browser cannot have drawn', async () => {
    expect((await put({ audience: 'everyone', charts: [] })).json.code).toBe('INVALID_REQUEST');
    expect((await put({ audience: 'link', charts: [], boardVersion: undefined })).json.code).toBe('INVALID_REQUEST');
    // Charts drawn from an older board: the board changed while the browser drew them.
    const older = await put({ audience: 'link', charts: [], boardVersion: (await version()) - 1 });
    expect(older.status).toBe(409);
    expect(older.json.code).toBe('PUBLISHING_BUSY');
    expect((await put({ audience: 'link', charts: [{ capsuleId: 'c-chart', table: rents, still: 'PHNjcmlwdD4=' }] })).json.error).toMatch('not a PNG');
    const bad = { ...rents, rows: [['Lyon', 'seven hundred', 'x']] };
    expect((await put({ audience: 'link', charts: [{ capsuleId: 'c-chart', table: bad }] })).json.error).toMatch('“Rent by city”: A number column');
    expect((await t.call('GET', `/api/projects/${pid}/publication`, { cookie: ann })).json.publication).toBeNull();
  });

  let url = '';
  it('publishes a page with the text escaped, the charts with only what they draw, and the pictures copied', async () => {
    const r = await put({ audience: 'link', charts: [{ capsuleId: 'c-chart', table: rents, still: PNG }] });
    expect(r.status).toBe(200);
    expect(r.json.publication).toMatchObject({ audience: 'link', live: true, stale: false, unpublishedAt: null });
    url = r.json.publication.url;
    expect(url).toMatch(/^http:\/\/localhost:5173\/a\/[a-z0-9]{12}-rents-in-lyon$/);

    const { status, html, res } = await page(url);
    expect(status).toBe(200);
    expect(res.headers.get('content-type')).toBe('text/html; charset=utf-8');
    expect(res.headers.get('content-security-policy')).toContain("script-src 'self'");
    expect(res.headers.get('content-security-policy')).toContain("frame-ancestors 'none'");
    expect(res.headers.get('x-robots-tag')).toBe('noindex');
    expect(html).toContain('<meta name="robots" content="noindex">');
    // The document's styles (lot 26) come inline: the title's font and size, a colour only when set.
    expect(html).toMatch(/<h1 class="piece__title" style="font-family:&quot;Newsreader&quot;, Georgia, serif;font-size:26pt;[^"]*">Rents in Lyon<\/h1>/);
    expect(html).toContain('<article class="piece piece--published piece--styled">');
    expect(html).not.toContain('data-colored');
    // Written text is escaped; its Markdown is rendered; links are marked as people's.
    expect(html).toContain('Rents rose <em>fast</em> &lt;script&gt;alert(1)&lt;/script&gt; in <a href="https://example.org/lyon" rel="nofollow ugc noopener">Lyon</a>.');
    expect(html).not.toContain('<script>alert');
    expect(html).toContain('<a href="#note-1" id="call-1"');
    expect(html).toMatch(/<li id="note-1" style="[^"]*font-size:9pt[^"]*">Ann, <em>Private &lt;diary&gt;<\/em>, 2020, p\. 2\./);
    // The chart: its still, and a data island with only the columns it draws.
    const island = /<script type="application\/json" id="chart-data-1">(.*?)<\/script>/.exec(html)?.[1] ?? '';
    expect(island).toContain('Paris \\u003cb\\u003e');
    expect(island).not.toContain('Secret');
    const data = JSON.parse(island);
    expect(data.table.columns.map((c: { name: string }) => c.name)).toEqual(['city', 'rent']);
    expect(data.chart.steps).toEqual([]);
    expect(html).toContain('Source: Rent survey, 2024');
    const still = /<img class="chart__still" src="([^"]+)"/.exec(html)?.[1] ?? '';
    expect(still).toMatch(/^\/a\/[a-z0-9]{12}\/1\/chart-1\.png$/);
    expect(html).toContain(`<meta property="og:image" content="${APP}${still}">`);
    const img = await t.request(still.replace(/^\/a\//, '/api/a/'));
    expect(img.status).toBe(200);
    expect(img.headers.get('content-type')).toBe('image/png');
    // The uploaded picture is copied; the one on another site is a link, not loaded.
    const pic = /<img src="(\/a\/[^"]+img-\d\.png)"/.exec(html)?.[1] ?? '';
    expect((await t.request(pic.replace(/^\/a\//, '/api/a/'))).status).toBe(200);
    expect(html).toContain('<a href="https://example.org/pic.png" rel="nofollow noopener noreferrer">Elsewhere</a>');
    expect(html).not.toContain('<img src="https://');
    expect(html).toContain('<script type="module" src="/reader/reader.js"></script>');
  });

  it('says when the board changed since, and republishes at the same address', async () => {
    // Lot 27: a heading 2 and a note of the author's, numbered before the citation's.
    await ops(bob, [{ op: 'updateCapsule', id: 'c-open', patch: { text: '## The trend\n\nRents rose, then fell.^[Over *ten* years.]' } }]);
    const status = (await t.call('GET', `/api/projects/${pid}/publication`, { cookie: bob })).json.publication;
    expect(status.stale).toBe(true);
    expect((await page(url)).html).toContain('Rents rose <em>fast</em>');
    // Without the chart this time: it says so on the page rather than vanishing.
    const r = await put({ audience: 'public', charts: [] });
    expect(r.json.publication).toMatchObject({ url, audience: 'public', stale: false });
    const { html, res } = await page(url);
    expect(html).toContain('Rents rose, then fell.<sup class="note-call"><a href="#note-1" id="call-1" aria-label="Note 1">1</a></sup>');
    expect(html).toMatch(/<h3 style="[^"]*font-size:12\.5pt[^"]*">The trend<\/h3>/);
    expect(html).toMatch(/<li id="note-1"[^>]*>Over <em>ten<\/em> years\./);
    expect(html).toContain('<a href="#note-2" id="call-2"');
    expect(html).toContain('[Rent by city: it could not be drawn when the piece was published]');
    expect(html).not.toContain('noindex');
    expect(res.headers.get('x-robots-tag')).toBeNull();
    // Version 1's files stay one version longer, for readers who opened it just before.
    const id = /\/a\/([a-z0-9]{12})-/.exec(url)![1];
    expect(fs.readdirSync(path.join(t.dataDir, 'published', id)).sort()).toEqual(['1', '2']);
    expect((await t.request(`/api/a/${id}/1/chart-1.png`)).status).toBe(200);
    // Renaming the project changes the page's title: the piece is out of date again.
    await t.call('PATCH', `/api/projects/${pid}`, { cookie: ann, body: { title: 'Rents in Lyon, again' } });
    expect((await t.call('GET', `/api/projects/${pid}/publication`, { cookie: ann })).json.publication.stale).toBe(true);
    const third = await put({ audience: 'public', charts: [] });
    expect(third.json.publication).toMatchObject({ url, stale: false });
    expect((await page(url)).html).toMatch(/<h1 class="piece__title" style="[^"]*">Rents in Lyon, again<\/h1>/);
    expect(fs.readdirSync(path.join(t.dataDir, 'published', id)).sort()).toEqual(['2', '3']);
    expect((await t.request(`/api/a/${id}/1/chart-1.png`)).status).toBe(404);
    // Any slug finds it; an unknown id is a 404 page.
    expect((await t.request(`/api/a/${id}`)).status).toBe(200);
    const none = await t.request('/api/a/zzzzzzzzzzzz-nothing');
    expect(none.status).toBe(404);
    expect(await none.text()).toContain('Nothing here');
  });

  it('places and numbers the figures as the layout and their capsules say (lot 34)', async () => {
    await ops(ann, [
      { op: 'updateWriting', patch: { layout: { figures: { numbered: true, caption: 'above', border: true, width: 80 } } } },
      { op: 'updateCapsule', id: 'c-pic', patch: { display: { width: 40, align: 'left' } } },
    ]);
    const r = await put({ audience: 'public', charts: [] });
    expect(r.status).toBe(200);
    const { html } = await page(url);
    // The picture: its own width and side, the layout's border, its number and caption above it.
    expect(html).toMatch(/<figure class="figure" style="width:40%;margin-left:0;margin-right:auto" data-border><figcaption class="chart__caption"[^>]*><strong>Figure 2\.<\/strong> A street\.<\/figcaption><img src="\/a\//);
    // The link to a picture elsewhere: the layout's width, centred, number 3.
    expect(html).toMatch(/<figure class="figure figure--link" style="width:80%;margin-left:auto;margin-right:auto" data-border><figcaption[^>]*><strong>Figure 3\.<\/strong> Elsewhere\./);
  });

  it('takes it down: the address answers 410 and the files go, until it is published again', async () => {
    const id = /\/a\/([a-z0-9]{12})-/.exec(url)![1];
    expect((await t.call('DELETE', `/api/projects/${pid}/publication`, { cookie: bob })).json.code).toBe('OWNER_ONLY');
    const r = await t.call('DELETE', `/api/projects/${pid}/publication`, { cookie: ann });
    expect(r.json.publication).toMatchObject({ live: false, unpublishedAt: expect.any(String) });
    // The owner still learns which sources a new publish would show.
    expect(r.json.privateSources).toEqual([{ id: expect.any(String), title: 'Private <diary>' }]);
    const gone = await page(url);
    expect(gone.status).toBe(410);
    expect(gone.html).toContain('This piece was unpublished');
    expect(fs.existsSync(path.join(t.dataDir, 'published', id))).toBe(false);
    const again = await put({ audience: 'link', charts: [] });
    expect(again.json.publication).toMatchObject({ url, live: true, audience: 'link' });
    expect((await page(url)).status).toBe(200);
  });

  it('takes a deleted project\'s piece down with it', async () => {
    expect((await t.call('DELETE', `/api/projects/${pid}`, { cookie: ann })).status).toBe(200);
    expect((await page(url)).status).toBe(410);
    await new Promise((r) => setTimeout(r, 50));
    expect(t.sql('select snapshot is null from publication where project_id = ?', pid)).toBe(1);
  });

  it('removes the published files when the account that owns them is deleted', async () => {
    const zoe = (await t.signUp('zoe@example.com', 'Zoe')).cookie;
    const p = (await t.call('POST', '/api/projects', { cookie: zoe, body: { title: 'Short-lived' } })).json.project.id;
    await t.call('POST', `/api/projects/${p}/ops`, { cookie: zoe, body: { since: 0, ops: [
      { id: 'z1', op: { op: 'addTopic', topic: { id: 't-z', title: 'Only' } } },
      { id: 'z2', op: { op: 'addCapsule', capsule: { id: 'c-z', title: 'Z', topic: 't-z', text: 'Something to read.' } } },
    ] } });
    const v = (await t.call('GET', `/api/projects/${p}`, { cookie: zoe })).json.version;
    const r = await t.call('PUT', `/api/projects/${p}/publication`, { cookie: zoe, body: { audience: 'link', charts: [], boardVersion: v } });
    expect(r.status).toBe(200);
    const id = /\/a\/([a-z0-9]{12})-/.exec(r.json.publication.url)![1];
    expect(fs.existsSync(path.join(t.dataDir, 'published', id))).toBe(true);
    expect((await t.call('POST', '/api/auth/delete-user', { cookie: zoe, body: { password: 'correct horse battery' } })).status).toBe(200);
    expect(fs.existsSync(path.join(t.dataDir, 'published', id))).toBe(false);
    expect((await t.request(`/api/a/${id}`)).status).toBe(404);
  });

  it('serves nothing, and publishes nothing for strangers, with publishing off', async () => {
    const off = await setup({ PUBLISHING: 'off' });
    const cookie = (await off.signUp('zed@example.com', 'Zed')).cookie;
    const p = (await off.call('POST', '/api/projects', { cookie, body: { title: 'Off' } })).json.project.id;
    expect((await off.call('GET', '/api/config')).json.publishing).toBe(false);
    expect((await off.call('GET', `/api/projects/${p}/publication`, { cookie })).json).toMatchObject({ enabled: false, canPublish: true });
    expect((await off.call('PUT', `/api/projects/${p}/publication`, { cookie, body: { audience: 'link', charts: [], boardVersion: 1 } })).json.code).toBe('PUBLISHING_OFF');
    expect((await off.request('/api/a/abcdefabcdef-x')).status).toBe(404);
  });
});
