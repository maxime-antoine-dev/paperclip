// End-to-end tests of lot 6 over the API: tags and dates on capsules, the search across
// projects (only your own, live ones), and a piece written in French (a new project's
// language, its published page and the page that asks a stranger to sign in).

import { beforeAll, describe, expect, it } from 'vitest';
import { setup } from './harness';

describe('comfort', () => {
  let t: Awaited<ReturnType<typeof setup>>;
  let ann = '';
  let bob = '';
  let n = 0;
  const ops = (cookie: string, pid: string, list: unknown[]) =>
    t.call('POST', `/api/projects/${pid}/ops`, { cookie, body: { since: 0, ops: list.map((op) => ({ id: `c${n++}`, op })) } });
  const project = async (cookie: string, title: string, extra: Record<string, unknown> = {}) =>
    (await t.call('POST', '/api/projects', { cookie, body: { title, ...extra } })).json.project.id as string;
  const board = async (cookie: string, pid: string) => (await t.call('GET', `/api/projects/${pid}`, { cookie })).json.board;
  const search = async (q: string, cookie = ann) => t.call('GET', `/api/search?q=${encodeURIComponent(q)}`, { cookie });
  const topicOf = async (pid: string) => (await board(ann, pid)).topics[0].id as string;

  beforeAll(async () => {
    t = await setup({ PUBLISHING: 'on' });
    ann = (await t.signUp('ann@example.com', 'Ann')).cookie;
    bob = (await t.signUp('bob@example.com', 'Bob')).cookie;
  });

  it('keeps tags and a date on a capsule, cleaned, and drops them when emptied', async () => {
    const pid = await project(ann, 'Tags');
    const topic = await topicOf(pid);
    const r = await ops(ann, pid, [
      { op: 'addCapsule', capsule: { id: 'k1', title: 'Prices', topic, tags: '#Housing, costs; housing', date: '2023-04' } },
    ]);
    expect(r.json.results[0].ok).toBe(true);
    let c = (await board(ann, pid)).capsules.find((x: { id: string }) => x.id === 'k1');
    expect(c).toMatchObject({ tags: ['Housing', 'costs'], date: '2023-04' });
    expect((await ops(ann, pid, [{ op: 'updateCapsule', id: 'k1', patch: { date: '2023-02-30' } }])).json.results[0].error).toBe('There is no 2023-02-30.');
    await ops(ann, pid, [{ op: 'updateCapsule', id: 'k1', patch: { tags: [], date: '' } }]);
    c = (await board(ann, pid)).capsules.find((x: { id: string }) => x.id === 'k1');
    expect(c.tags).toBeUndefined();
    expect(c.date).toBeUndefined();
  });

  it('searches the capsules of every project you are in, by words and #tags', async () => {
    const a1 = await project(ann, 'Lyon housing');
    const a2 = await project(ann, 'Paris notes');
    const b1 = await project(bob, 'Bob alone');
    await ops(ann, a1, [
      { op: 'addCapsule', capsule: { id: 's1', title: 'Rent caps', topic: await topicOf(a1), text: 'Lyon capped rents in 2021.', tags: ['housing', 'policy'] } },
      { op: 'addCapsule', capsule: { id: 's2', title: 'Tram lines', topic: await topicOf(a1), text: 'Transport, not rents.' } },
    ]);
    await ops(ann, a2, [{ op: 'addCapsule', capsule: { id: 's3', title: 'Paris rents', topic: await topicOf(a2), tags: ['housingcrisis'] } }]);
    await ops(bob, b1, [{ op: 'addCapsule', capsule: { id: 's4', title: 'Bob rents', topic: (await board(bob, b1)).topics[0].id } }]);

    const words = await search('RENTS');
    expect(words.status).toBe(200);
    expect(words.json.more).toBe(false);
    // Bob's project is not Ann's; every word must match, in any case.
    expect(words.json.hits.map((h: { capsule: { id: string } }) => h.capsule.id).sort()).toEqual(['s1', 's2', 's3']);
    const s1 = words.json.hits.find((h: { capsule: { id: string } }) => h.capsule.id === 's1');
    expect(s1).toMatchObject({ project: { id: a1, title: 'Lyon housing' }, capsule: { title: 'Rent caps', tags: ['housing', 'policy'], date: null }, snippet: 'Lyon capped rents in 2021.' });

    // A #tag matches a tag by its start; words narrow it further.
    expect((await search('#housing')).json.hits.map((h: { capsule: { id: string } }) => h.capsule.id).sort()).toEqual(['s1', 's3']);
    expect((await search('#housing lyon')).json.hits.map((h: { capsule: { id: string } }) => h.capsule.id)).toEqual(['s1']);
    expect((await search('#nothing')).json.hits).toEqual([]);
    expect((await search('   ')).json).toEqual({ hits: [], more: false });

    // Bob is invited into a1: he finds it now. A deleted project drops out.
    const invite = await t.call('POST', `/api/projects/${a1}/invites`, { cookie: ann, body: { email: 'bob@example.com', role: 'viewer' } });
    await t.call('POST', `/api/invites/${invite.json.inviteLink.split('/invite/')[1]}/accept`, { cookie: bob });
    expect((await search('rents', bob)).json.hits.map((h: { capsule: { id: string } }) => h.capsule.id).sort()).toEqual(['s1', 's2', 's4']);
    expect((await t.call('DELETE', `/api/projects/${a2}`, { cookie: ann })).status).toBe(200);
    expect((await search('rents')).json.hits.map((h: { capsule: { id: string } }) => h.capsule.id).sort()).toEqual(['s1', 's2']);

    expect((await t.call('GET', '/api/search?q=rents')).status).toBe(401);
  });

  it('finds a capsule by the source it cites, without accents, and shows its text as plain words', async () => {
    const pid = await project(ann, 'Sources');
    const topic = await topicOf(pid);
    const src = (await t.call('POST', '/api/sources', { cookie: ann, body: { source: { title: 'Enquête Logement', authors: ['Insee'], year: 2024 } } })).json.source.id;
    await ops(ann, pid, [{ op: 'addCapsule', capsule: { id: 'q1', title: 'Vacance', topic, sourceId: src, text: '**Rents** rose, see [the survey](https://example.org).' } }]);
    const hit = (await search('enquete logement')).json.hits;
    expect(hit.map((h: { capsule: { id: string } }) => h.capsule.id)).toEqual(['q1']);
    expect(hit[0].snippet).toBe('Rents rose, see the survey.');
    expect((await search('insee')).json.hits.map((h: { capsule: { id: string } }) => h.capsule.id)).toEqual(['q1']);
  });

  it('answers at most 100 hits, and says there were more', async () => {
    const pid = await project(ann, 'Many');
    const topic = await topicOf(pid);
    const add = (from: number, to: number) => ops(ann, pid, Array.from({ length: to - from }, (_, i) => ({ op: 'addCapsule', capsule: { id: `m${from + i}`, title: `Zebra ${from + i}`, topic } })));
    await add(0, 50);
    await add(50, 105);
    const r = await search('zebra');
    expect(r.json.hits).toHaveLength(100);
    expect(r.json.more).toBe(true);
  });

  it('writes a new project in the language asked for, and chooses none without a known one', async () => {
    const fr = await project(ann, 'En français', { language: 'fr', template: 'article' });
    const b = await board(ann, fr);
    expect(b.writing.language).toBe('fr');
    // Its starting topics are in French too.
    expect(b.topics.slice(0, 3).map((x: { title: string }) => x.title)).toEqual(['À trier', 'L’accroche', 'Contexte']);
    expect((await board(ann, await project(ann, 'Default'))).writing).not.toHaveProperty('language');
    expect((await board(ann, await project(ann, 'X', { language: 'klingon' }))).writing).not.toHaveProperty('language');
    expect((await ops(ann, fr, [{ op: 'updateWriting', patch: { language: 'de' } }])).json.results[0].ok).toBe(true);
    expect((await ops(ann, fr, [{ op: 'updateWriting', patch: { language: 'xx' } }])).json.results[0].error).toMatch('Unknown language');
  });

  it('publishes a French piece as a French page, and asks a stranger to sign in in French', async () => {
    const pid = await project(ann, 'Loyers à Lyon', { language: 'fr' });
    const source = (await t.call('POST', '/api/sources', { cookie: ann, body: { source: { title: 'Enquête loyers', authors: ['Insee'], year: 2024 } } })).json.source.id;
    // A section of the piece (the first topic is the inbox, which the piece leaves out).
    await ops(ann, pid, [
      { op: 'addTopic', topic: { id: 't-fr', title: 'Constats' } },
      { op: 'addCapsule', capsule: { id: 'f1', title: 'Hausse', topic: 't-fr', text: 'Les loyers ont monté.', sourceId: source } },
    ]);
    const version = (await t.call('GET', `/api/projects/${pid}`, { cookie: ann })).json.version;
    const put = (audience: string) => t.call('PUT', `/api/projects/${pid}/publication`, { cookie: ann, body: { audience, charts: [], boardVersion: version } });
    const first = await put('link');
    expect(first.json).toMatchObject({ publication: { live: true } });
    const url = first.json.publication.url as string;
    const open = async () => {
      const res = await t.request(new URL(url).pathname.replace(/^\/a\//, '/api/a/'));
      return { status: res.status, html: await res.text() };
    };
    let page = await open();
    expect(page.status).toBe(200);
    expect(page.html).toContain('<html lang="fr">');
    for (const word of ['min de lecture', 'Publié le', 'Retour au texte', 'Références', 'Publié avec']) expect(page.html).toContain(word);
    expect(page.html).not.toContain('min read');

    await put('friends');
    page = await open();
    expect(page.status).toBe(401);
    expect(page.html).toContain('<html lang="fr">');
    expect(page.html).toContain('Connectez-vous pour lire ce texte');
  });
});
