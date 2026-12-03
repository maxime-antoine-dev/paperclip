// End-to-end tests of working together (lot 5): friends and their requests, a friend's
// library, pieces shared with friends, comments, presence, activity and ownership transfer.

import { beforeAll, describe, expect, it } from 'vitest';
import { DataSource } from 'typeorm';
import type { SessionUser } from '../src/common/session/session-user';
import { FriendsService } from '../src/friends/friends.service';
import { setup } from './harness';

type Live = { events: { type: string; data: any }[]; until: (pred: (e: { type: string; data: any }) => boolean) => Promise<{ type: string; data: any }>; close: () => void };

/** Opens a project's live events as a board would, and keeps every event it gets. */
async function live(t: Awaited<ReturnType<typeof setup>>, pid: string, cookie: string): Promise<Live> {
  const ctrl = new AbortController();
  const res = await t.request(`/api/projects/${pid}/events`, { headers: { cookie }, signal: ctrl.signal });
  const reader = res.body!.getReader();
  const decoder = new TextDecoder();
  const events: { type: string; data: any }[] = [];
  let buf = '';
  void (async () => {
    try {
      for (;;) {
        const { value, done } = await reader.read();
        if (done) return;
        buf += decoder.decode(value, { stream: true });
        for (let i = buf.indexOf('\n\n'); i >= 0; i = buf.indexOf('\n\n')) {
          const chunk = buf.slice(0, i);
          buf = buf.slice(i + 2);
          const type = /^event: (.*)$/m.exec(chunk)?.[1];
          const data = /^data: (.*)$/m.exec(chunk)?.[1];
          if (type) events.push({ type, data: data ? JSON.parse(data) : null });
        }
      }
    } catch {
      // Aborted.
    }
  })();
  const until: Live['until'] = async (pred) => {
    for (let i = 0; i < 150; i++) {
      const hit = [...events].reverse().find(pred);
      if (hit) return hit;
      await new Promise((r) => setTimeout(r, 20));
    }
    throw new Error(`No such event among ${JSON.stringify(events.map((e) => e.type))}`);
  };
  return { events, until, close: () => ctrl.abort() };
}

describe('working together', () => {
  let t: Awaited<ReturnType<typeof setup>>;
  let ann = '';
  let bob = '';
  let cat = '';
  let ids: Record<string, string> = {};
  let pid = '';
  const me = async (cookie: string) => (await t.call('GET', '/api/me', { cookie })).json.user.id as string;

  beforeAll(async () => {
    // Publishing to strangers stays off: everything here works without it.
    t = await setup({ PUBLISHING: 'off' });
    ann = (await t.signUp('ann@example.com', 'Ann')).cookie;
    bob = (await t.signUp('bob@example.com', 'Bob')).cookie;
    cat = (await t.signUp('cat@example.com', 'Cat')).cookie;
    ids = { ann: await me(ann), bob: await me(bob), cat: await me(cat) };
    pid = (await t.call('POST', '/api/projects', { cookie: ann, body: { title: 'Rents in Lyon' } })).json.project.id;
  });

  describe('friends', () => {
    it('answers a request the same whether the address has an account or not, and matches it when one signs up', async () => {
      const unknown = await t.call('POST', '/api/friends/requests', { cookie: ann, body: { email: 'Dan@Example.com' } });
      const known = await t.call('POST', '/api/friends/requests', { cookie: ann, body: { email: 'bob@example.com' } });
      expect(unknown.status).toBe(200);
      expect(known.status).toBe(200);
      expect(known.json.outgoing.map((r: { to: string }) => r.to).sort()).toEqual(['bob@example.com', 'dan@example.com']);
      expect(known.json.friends).toEqual([]);
      // Bob sees it; Dan sees it once he signs up with that address.
      const bobs = (await t.call('GET', '/api/friends', { cookie: bob })).json;
      expect(bobs.incoming).toEqual([{ id: expect.any(String), from: { id: ids.ann, name: 'Ann', email: 'ann@example.com' }, createdAt: expect.any(String) }]);
      const dan = (await t.signUp('dan@example.com', 'Dan')).cookie;
      const dans = (await t.call('GET', '/api/friends', { cookie: dan })).json;
      expect(dans.incoming.map((r: { from: { name: string } }) => r.from.name)).toEqual(['Ann']);
      // Dan declines; Ann is not told, the request is just gone.
      await t.call('DELETE', `/api/friends/requests/${dans.incoming[0].id}`, { cookie: dan });
      expect((await t.call('GET', '/api/friends', { cookie: ann })).json.outgoing.map((r: { to: string }) => r.to)).toEqual(['bob@example.com']);
      // Bob accepts: friends on both sides.
      const accepted = await t.call('POST', `/api/friends/requests/${bobs.incoming[0].id}/accept`, { cookie: bob });
      expect(accepted.json.friends).toEqual([{ id: ids.ann, name: 'Ann', email: 'ann@example.com', since: expect.any(String) }]);
      expect((await t.call('GET', '/api/friends', { cookie: ann })).json).toMatchObject({ friends: [{ id: ids.bob }], outgoing: [] });
    });

    it('refuses requests from an address not confirmed yet, when the server sends email', async () => {
      // The tests send no email, so the rule is checked on the service, as with SMTP on.
      const withMail = new FriendsService({ ...t.config, smtpUrl: 'smtp://mail.example' }, t.get(DataSource));
      const ann1 = { id: ids.ann, email: 'ann@example.com', name: 'Ann', emailVerified: false } as SessionUser;
      await expect(withMail.request(ann1, { email: 'someone@example.com' })).rejects.toMatchObject({ code: 'EMAIL_NOT_VERIFIED' });
      expect(t.sql('select count(*) from friend_request where to_email = ?', 'someone@example.com')).toBe(0);
    });

    it('refuses yourself and bad addresses, and makes two requests crossing a friendship', async () => {
      expect((await t.call('POST', '/api/friends/requests', { cookie: ann, body: { email: 'ann@example.com' } })).json.code).toBe('INVALID_REQUEST');
      expect((await t.call('POST', '/api/friends/requests', { cookie: ann, body: { email: 'not an address' } })).json.code).toBe('INVALID_REQUEST');
      expect((await t.call('POST', '/api/friends/requests', { body: { email: 'x@example.com' } })).status).toBe(401);
      // Cat asks Ann, then Ann asks Cat: the second is an accept.
      await t.call('POST', '/api/friends/requests', { cookie: cat, body: { email: 'ann@example.com' } });
      const crossed = await t.call('POST', '/api/friends/requests', { cookie: ann, body: { email: 'cat@example.com' } });
      expect(crossed.json.friends.map((f: { name: string }) => f.name)).toEqual(['Bob', 'Cat']);
      expect(crossed.json.incoming).toEqual([]);
      // Cat ends it, for both.
      await t.call('DELETE', `/api/friends/${ids.ann}`, { cookie: cat });
      expect((await t.call('GET', '/api/friends', { cookie: ann })).json.friends.map((f: { name: string }) => f.name)).toEqual(['Bob']);
    });

    it('suggests the people of your projects, asked by name without learning their address', async () => {
      const invite = await t.call('POST', `/api/projects/${pid}/invites`, { cookie: ann, body: { email: 'cat@example.com', role: 'viewer' } });
      await t.call('POST', `/api/invites/${invite.json.inviteLink.split('/invite/')[1]}/accept`, { cookie: cat });
      const cats = (await t.call('GET', '/api/friends', { cookie: cat })).json;
      expect(cats.suggestions).toEqual([{ id: ids.ann, name: 'Ann' }]);
      const asked = await t.call('POST', '/api/friends/requests', { cookie: cat, body: { userId: ids.ann } });
      expect(asked.json.outgoing).toEqual([{ id: expect.any(String), to: 'Ann', createdAt: expect.any(String) }]);
      expect(asked.json.suggestions).toEqual([]);
      // Someone you share nothing with cannot be asked by id.
      expect((await t.call('POST', '/api/friends/requests', { cookie: cat, body: { userId: ids.bob } })).json.code).toBe('NOT_FOUND');
      const anns = (await t.call('GET', '/api/friends', { cookie: ann })).json;
      expect(anns.incoming.map((r: { from: { name: string } }) => r.from.name)).toEqual(['Cat']);
      await t.call('POST', `/api/friends/requests/${anns.incoming[0].id}/accept`, { cookie: ann });
    });
  });

  describe("a friend's library", () => {
    let shared = '';
    let hidden = '';
    beforeAll(async () => {
      shared = (await t.call('POST', '/api/sources', { cookie: ann, body: { source: { title: 'Rent survey', year: 2024, doi: '10.1234/rents', note: 'my private note', check: 'verify the year' } } })).json.source.id;
      hidden = (await t.call('POST', '/api/sources', { cookie: ann, body: { source: { title: 'My diary', visibility: 'private' } } })).json.source.id;
    });

    it('shows a friend your sources except the hidden ones, without notes or documents', async () => {
      const seen = (await t.call('GET', '/api/sources/friends', { cookie: bob })).json.sources;
      expect(seen.map((s: { title: string }) => s.title)).toEqual(['Rent survey']);
      expect(seen[0]).toMatchObject({ id: shared, owner: { id: ids.ann, name: 'Ann' }, doi: '10.1234/rents' });
      expect(seen[0]).not.toHaveProperty('note');
      expect(seen[0]).not.toHaveProperty('check');
      expect(seen[0]).not.toHaveProperty('file');
      // Dan is no friend of Ann's.
      const dan = (await t.signUp('dan2@example.com', 'Dan')).cookie;
      expect((await t.call('GET', '/api/sources/friends', { cookie: dan })).json.sources).toEqual([]);
    });

    it("copies a friend's source into your library, noting whose it was, once", async () => {
      const copy = await t.call('POST', `/api/sources/${shared}/copy`, { cookie: bob });
      expect(copy.status).toBe(201);
      expect(copy.json.source).toMatchObject({ title: 'Rent survey', doi: '10.1234/rents', note: '', check: '', visibility: 'friends', copiedFrom: 'Ann' });
      expect(copy.json.source.id).not.toBe(shared);
      const again = await t.call('POST', `/api/sources/${shared}/copy`, { cookie: bob });
      expect(again.status).toBe(200);
      expect(again.json).toMatchObject({ reused: true, source: { id: copy.json.source.id } });
      // A hidden source, or a stranger's, cannot be copied.
      expect((await t.call('POST', `/api/sources/${hidden}/copy`, { cookie: bob })).json.code).toBe('NOT_FOUND');
      const dan = (await t.signUp('dan3@example.com', 'Dan')).cookie;
      expect((await t.call('POST', `/api/sources/${shared}/copy`, { cookie: dan })).json.code).toBe('NOT_FOUND');
      // Bob's library has it, as his own.
      expect((await t.call('GET', '/api/sources', { cookie: bob })).json.sources.map((s: { copiedFrom?: string }) => s.copiedFrom)).toEqual(['Ann']);
    });
  });

  describe('a piece shared with friends', () => {
    let url = '';
    beforeAll(async () => {
      const v = (await t.call('POST', `/api/projects/${pid}/ops`, {
        cookie: ann,
        body: { since: 0, ops: [
          { id: 'a1', op: { op: 'addTopic', topic: { id: 't-1', title: 'Findings' } } },
          { id: 'a2', op: { op: 'addCapsule', capsule: { id: 'c-1', title: 'Rents rose', topic: 't-1', text: 'Rents rose by a third.' } } },
        ] },
      })).json;
      expect(v.results.every((r: { ok: boolean }) => r.ok)).toBe(true);
    });

    it('publishes for friends with publishing off, but not for strangers', async () => {
      const version = (await t.call('GET', `/api/projects/${pid}`, { cookie: ann })).json.version;
      const status = (await t.call('GET', `/api/projects/${pid}/publication`, { cookie: ann })).json;
      expect(status).toMatchObject({ enabled: false, canPublish: true });
      const link = await t.call('PUT', `/api/projects/${pid}/publication`, { cookie: ann, body: { audience: 'link', charts: [], boardVersion: version } });
      expect(link.json.code).toBe('PUBLISHING_OFF');
      const r = await t.call('PUT', `/api/projects/${pid}/publication`, { cookie: ann, body: { audience: 'friends', charts: [], boardVersion: version } });
      expect(r.status).toBe(200);
      expect(r.json.publication).toMatchObject({ audience: 'friends', live: true });
      url = new URL(r.json.publication.url).pathname.replace(/^\/a\//, '/api/a/');
    });

    it('lets friends read it, names its author, and keeps everyone else out', async () => {
      const friend = await t.request(url, { headers: { cookie: bob } });
      expect(friend.status).toBe(200);
      expect(friend.headers.get('cache-control')).toBe('private, no-cache');
      expect(friend.headers.get('x-robots-tag')).toBe('noindex');
      const html = await friend.text();
      expect(html).toContain('By Ann · ');
      expect(html).toContain('Rents rose by a third.');
      // Signed out: a page that says to sign in, and comes back here after.
      const out = await t.request(url);
      expect(out.status).toBe(401);
      expect(await out.text()).toContain(`/signin?next=${encodeURIComponent(url.replace(/^\/api/, ''))}`);
      // Signed in, but no friend of Ann's: nothing here.
      const dan = (await t.signUp('dan4@example.com', 'Dan')).cookie;
      expect((await t.request(url, { headers: { cookie: dan } })).status).toBe(404);
      // The author reads it too.
      expect((await t.request(url, { headers: { cookie: ann } })).status).toBe(200);
      // A member of the project reads it, friend or not: the app shows them where it is.
      const invite = (await t.call('POST', `/api/projects/${pid}/invites`, { cookie: ann, body: { email: 'dan4@example.com', role: 'viewer' } })).json;
      await t.call('POST', `/api/invites/${invite.inviteLink.split('/invite/')[1]}/accept`, { cookie: dan });
      expect((await t.request(url, { headers: { cookie: dan } })).status).toBe(200);
      await t.call('DELETE', `/api/projects/${pid}/members/${await me(dan)}`, { cookie: ann });
      expect((await t.request(url, { headers: { cookie: dan } })).status).toBe(404);
    });

    it('says a piece taken down is gone, rather than asking to sign in', async () => {
      await t.call('DELETE', `/api/projects/${pid}/publication`, { cookie: ann });
      expect((await t.request(url)).status).toBe(410);
      const version = (await t.call('GET', `/api/projects/${pid}`, { cookie: ann })).json.version;
      const again = await t.call('PUT', `/api/projects/${pid}/publication`, { cookie: ann, body: { audience: 'friends', charts: [], boardVersion: version } });
      expect(again.status).toBe(200);
      expect((await t.request(url)).status).toBe(401);
    });

    it("lists it among the friend's articles, and not once they are no longer friends", async () => {
      const list = (await t.call('GET', '/api/publications/friends', { cookie: bob })).json.articles;
      expect(list).toEqual([expect.objectContaining({ title: 'Rents in Lyon', author: { id: ids.ann, name: 'Ann' }, audience: 'friends', minutes: 1 })]);
      expect((await t.call('GET', '/api/publications/friends', { cookie: ann })).json.articles).toEqual([]);
      await t.call('DELETE', `/api/friends/${ids.ann}`, { cookie: bob });
      expect((await t.call('GET', '/api/publications/friends', { cookie: bob })).json.articles).toEqual([]);
      expect((await t.request(url, { headers: { cookie: bob } })).status).toBe(404);
      expect((await t.call('GET', '/api/sources/friends', { cookie: bob })).json.sources).toEqual([]);
      // Friends again, for what follows.
      await t.call('POST', '/api/friends/requests', { cookie: bob, body: { email: 'ann@example.com' } });
      await t.call('POST', '/api/friends/requests', { cookie: ann, body: { email: 'bob@example.com' } });
    });
  });

  describe('comments', () => {
    beforeAll(async () => {
      const invite = await t.call('POST', `/api/projects/${pid}/invites`, { cookie: ann, body: { email: 'bob@example.com', role: 'editor' } });
      await t.call('POST', `/api/invites/${invite.json.inviteLink.split('/invite/')[1]}/accept`, { cookie: bob });
    });

    it('lets editors comment on a capsule and viewers read, live on open boards', async () => {
      const heard: string[] = [];
      const stop = t.subscribe(pid, (e) => heard.push(e.type));
      const added = await t.call('POST', `/api/projects/${pid}/comments`, { cookie: bob, body: { capsuleId: 'c-1', body: '  Source for *a third*?  ' } });
      expect(added.status).toBe(201);
      expect(added.json.comments).toEqual([{
        id: expect.any(String), capsuleId: 'c-1', author: { id: ids.bob, name: 'Bob' }, body: 'Source for *a third*?',
        createdAt: expect.any(String), editedAt: null, resolvedAt: null, resolvedBy: null, via: null,
      }]);
      expect(heard).toContain('comments');
      stop();
      // Cat is a viewer: she reads, she does not write.
      expect((await t.call('GET', `/api/projects/${pid}/comments`, { cookie: cat })).json.comments).toHaveLength(1);
      expect((await t.call('POST', `/api/projects/${pid}/comments`, { cookie: cat, body: { capsuleId: 'c-1', body: 'Hi' } })).json.code).toBe('READ_ONLY');
      // Not on a capsule that is not there, not empty, not too long.
      expect((await t.call('POST', `/api/projects/${pid}/comments`, { cookie: bob, body: { capsuleId: 'c-nope', body: 'Hi' } })).json.code).toBe('NOT_FOUND');
      expect((await t.call('POST', `/api/projects/${pid}/comments`, { cookie: bob, body: { capsuleId: 'c-1', body: '   ' } })).json.code).toBe('INVALID_REQUEST');
      expect((await t.call('POST', `/api/projects/${pid}/comments`, { cookie: bob, body: { capsuleId: 'c-1', body: 'x'.repeat(4001) } })).json.code).toBe('INVALID_REQUEST');
    });

    it('lets the author edit, an editor resolve, and the author or the owner delete', async () => {
      const [c] = (await t.call('GET', `/api/projects/${pid}/comments`, { cookie: ann })).json.comments;
      expect((await t.call('PATCH', `/api/projects/${pid}/comments/${c.id}`, { cookie: ann, body: { body: 'Mine now' } })).json.code).toBe('NOT_AUTHOR');
      const edited = await t.call('PATCH', `/api/projects/${pid}/comments/${c.id}`, { cookie: bob, body: { body: 'Which source says a third?' } });
      expect(edited.json.comments[0]).toMatchObject({ body: 'Which source says a third?', editedAt: expect.any(String) });
      const resolved = await t.call('PUT', `/api/projects/${pid}/comments/${c.id}/resolved`, { cookie: ann, body: { resolved: true } });
      expect(resolved.json.comments[0]).toMatchObject({ resolvedAt: expect.any(String), resolvedBy: { id: ids.ann, name: 'Ann' } });
      const reopened = await t.call('PUT', `/api/projects/${pid}/comments/${c.id}/resolved`, { cookie: bob, body: { resolved: false } });
      expect(reopened.json.comments[0]).toMatchObject({ resolvedAt: null, resolvedBy: null });
      // Ann's own comment: Bob cannot delete it, Ann deletes Bob's as the owner.
      const mine = (await t.call('POST', `/api/projects/${pid}/comments`, { cookie: ann, body: { capsuleId: 'c-1', body: 'The 2024 survey.' } })).json.comments[1];
      expect((await t.call('DELETE', `/api/projects/${pid}/comments/${mine.id}`, { cookie: bob })).json.code).toBe('NOT_AUTHOR');
      const left = await t.call('DELETE', `/api/projects/${pid}/comments/${c.id}`, { cookie: ann });
      expect(left.json.comments.map((x: { id: string }) => x.id)).toEqual([mine.id]);
    });
  });

  describe('presence', () => {
    it('says who has the board open and which capsule, and forgets them when they leave', async () => {
      const a = await live(t, pid, ann);
      const hello = await a.until((e) => e.type === 'hello');
      const b = await live(t, pid, bob);
      const both = await b.until((e) => e.type === 'presence' && e.data.people.length === 2);
      expect(both.data.people.map((p: { name: string }) => p.name).sort()).toEqual(['Ann', 'Bob']);
      // Ann opens a capsule in redact mode: Bob sees it.
      const set = await t.call('PUT', `/api/projects/${pid}/presence`, { cookie: ann, body: { connection: hello.data.connection, capsuleId: 'c-1', view: 'write' } });
      expect(set.status).toBe(200);
      const focused = await b.until((e) => e.type === 'presence' && e.data.people.some((p: { name: string; capsuleId: string | null }) => p.name === 'Ann' && p.capsuleId === 'c-1'));
      expect(focused.data.people.find((p: { name: string }) => p.name === 'Ann')).toEqual({ id: ids.ann, name: 'Ann', capsuleId: 'c-1', view: 'write' });
      // Someone else's connection, or a closed one, cannot be used.
      expect((await t.call('PUT', `/api/projects/${pid}/presence`, { cookie: bob, body: { connection: hello.data.connection, capsuleId: null, view: 'board' } })).json.code).toBe('NOT_FOUND');
      a.close();
      const alone = await b.until((e) => e.type === 'presence' && e.data.people.length === 1);
      expect(alone.data.people[0].name).toBe('Bob');
      b.close();
    });
  });

  describe('activity', () => {
    it('tells who did what: board changes grouped, comments, who joined, publishing', async () => {
      const items = (await t.call('GET', `/api/projects/${pid}/activity`, { cookie: cat })).json.items as { kind: string; who: { name: string }; text: string; capsules: { title: string }[] }[];
      const line = (kind: string) => items.filter((i) => i.kind === kind).map((i) => `${i.who.name} ${i.text}`);
      expect(line('board')).toEqual(['Ann added 1 capsule, changed a topic or a setting']);
      expect(items.find((i) => i.kind === 'board')!.capsules).toEqual([{ id: 'c-1', title: 'Rents rose' }]);
      expect(line('comment')).toEqual(['Ann commented: “The 2024 survey.”']);
      expect(line('joined').sort()).toEqual(['Bob joined as editor', 'Cat joined as viewer']);
      expect(line('published')).toEqual(['Ann published the piece for friends']);
      expect((await t.call('GET', `/api/projects/${pid}/activity`)).json.code).toBe('PROJECT_NOT_FOUND');
    });
  });

  describe('ownership transfer', () => {
    it('makes a member the owner, the owner an editor, and moves the published piece', async () => {
      expect((await t.call('POST', `/api/projects/${pid}/transfer`, { cookie: bob, body: { userId: ids.bob } })).json.code).toBe('OWNER_ONLY');
      expect((await t.call('POST', `/api/projects/${pid}/transfer`, { cookie: ann, body: { userId: ids.ann } })).json.code).toBe('INVALID_REQUEST');
      const dan = (await t.signUp('dan5@example.com', 'Dan')).cookie;
      expect((await t.call('POST', `/api/projects/${pid}/transfer`, { cookie: ann, body: { userId: await me(dan) } })).json.code).toBe('NOT_FOUND');
      const r = await t.call('POST', `/api/projects/${pid}/transfer`, { cookie: ann, body: { userId: ids.bob } });
      expect(r.status).toBe(200);
      expect(Object.fromEntries(r.json.members.map((m: { name: string; role: string }) => [m.name, m.role]))).toEqual({ Ann: 'editor', Bob: 'owner', Cat: 'viewer' });
      expect((await t.call('GET', `/api/projects/${pid}`, { cookie: ann })).json.project.role).toBe('editor');
      expect((await t.call('DELETE', `/api/projects/${pid}`, { cookie: ann })).json.code).toBe('OWNER_ONLY');
      await new Promise((res) => setTimeout(res, 50));
      expect(t.sql('select owner_id from publication where project_id = ?', pid)).toBe(ids.bob);
      expect(t.sql('select owner_id from project where id = ?', pid)).toBe(ids.bob);
      // Bob's piece now: it names him, and the owner's dialog is his.
      const status = (await t.call('GET', `/api/projects/${pid}/publication`, { cookie: bob })).json;
      expect(status).toMatchObject({ canPublish: true, publication: { live: true } });
      const page = await (await t.request(new URL(status.publication.url).pathname.replace(/^\/a\//, '/api/a/'), { headers: { cookie: ann } })).text();
      expect(page).toContain('By Bob · ');
      // The activity still knows Ann made it and Bob joined it.
      const joined = ((await t.call('GET', `/api/projects/${pid}/activity`, { cookie: bob })).json.items as { kind: string; who: { name: string }; text: string }[])
        .filter((i) => i.kind === 'joined').map((i) => `${i.who.name} ${i.text}`).sort();
      expect(joined).toEqual(['Bob joined, and owns the project now', 'Cat joined as viewer']);
    });
  });
});
