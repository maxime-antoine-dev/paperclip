// End-to-end tests of lot 7, the public server: the storage quota, limits on sign-ups and on
// the mail they send, reports of published pages and their removal, suspended accounts, the
// admin page, the terms, the readiness check, a busy database, and the operator's backup,
// restore and purge.

import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import { CommandBus } from '@nestjs/cqrs';
import { QueryFailedError } from 'typeorm';
import { describe, expect, it } from 'vitest';
import { MailLimits } from '../src/auth/mail-limits';
import { toErrorResponse } from '../src/common/filters/all-exceptions.filter';
import { backup, listBackups, restore } from '../src/operations/backup';
import { PurgeDeletedProjectsCommand } from '../src/projects/commands/purge-deleted-projects/purge-deleted-projects.command';
import { APP, setup } from './harness';

type T = Awaited<ReturnType<typeof setup>>;

const PNG = 'iVBORw0KGgoAAAANSUhEUgAAAAEAAAABCAYAAAAfFcSJAAAADUlEQVR42mP8z8BQDwAEhQGAhKmMIQAAAABJRU5ErkJggg==';

/** An "image" of `kb` kilobytes: the API checks the declared type, not the bytes. */
async function upload(t: T, cookie: string, pid: string, kb: number) {
  const form = new FormData();
  const bytes = Buffer.concat([Buffer.from(PNG, 'base64'), Buffer.alloc(kb * 1024)]);
  form.append('file', new File([bytes], 'big.png', { type: 'image/png' }));
  const res = await t.request(`/api/projects/${pid}/files`, { method: 'POST', headers: { origin: APP, cookie }, body: form });
  return { status: res.status, json: await res.json() };
}

const project = async (t: T, cookie: string, title: string) => (await t.call('POST', '/api/projects', { cookie, body: { title } })).json.project.id as string;

/** A project with one written section, published at a link. Answers its page's address. */
async function published(t: T, cookie: string, title: string) {
  const pid = await project(t, cookie, title);
  const r = await t.call('POST', `/api/projects/${pid}/ops`, {
    cookie,
    body: { since: 0, ops: [
      { id: 'o1', op: { op: 'addTopic', topic: { id: 't-findings', title: 'Findings' } } },
      { id: 'o2', op: { op: 'addCapsule', capsule: { id: 'c-rents', title: 'Rents', topic: 't-findings', text: 'Rents rose.' } } },
    ] },
  });
  expect(r.json.results.every((x: { ok: boolean }) => x.ok)).toBe(true);
  const version = (await t.call('GET', `/api/projects/${pid}`, { cookie })).json.version;
  const put = await t.call('PUT', `/api/projects/${pid}/publication`, { cookie, body: { audience: 'link', charts: [], boardVersion: version } });
  expect(put.json.error ?? put.status).toBe(200);
  const url = put.json.publication.url as string;
  return { pid, url, id: new URL(url).pathname.slice(3, 15), path: new URL(url).pathname.replace(/^\/a\//, '/api/a/') };
}

const page = async (t: T, path: string) => {
  const res = await t.request(path);
  return { status: res.status, html: await res.text() };
};

describe('the storage quota', () => {
  it('counts what an account owns, refuses more, and follows a transferred project', async () => {
    const t = await setup({ QUOTA_MB: '1' });
    const ann = (await t.signUp('ann@example.com', 'Ann')).cookie;
    const bob = (await t.signUp('bob@example.com', 'Bob')).cookie;
    const pid = await project(t, ann, 'Pictures');
    expect((await upload(t, ann, pid, 600)).status).toBe(201);

    const mine = (await t.call('GET', '/api/me/storage', { cookie: ann })).json;
    expect(mine.quota).toBe(1024 * 1024);
    expect(mine.use.images).toBeGreaterThan(600 * 1024);
    expect(mine.use.boards).toBeGreaterThan(0);
    expect(mine.use.total).toBe(mine.use.images + mine.use.documents + mine.use.boards + mine.use.publications);

    // Over the quota: refused with the reason, and nothing is stored.
    const over = await upload(t, ann, pid, 500);
    expect(over.status).toBe(413);
    expect(over.json.code).toBe('QUOTA_EXCEEDED');
    expect(over.json.error).toMatch(/Your storage is full/);
    expect(t.sql('select count(*) from upload')).toBe(1);

    // A document counts too.
    const doc = new FormData();
    doc.append('file', new File([Buffer.alloc(500 * 1024)], 'notes.txt', { type: 'text/plain' }));
    const sent = await t.request('/api/sources', { method: 'POST', headers: { origin: APP, cookie: ann }, body: doc });
    expect(sent.status).toBe(413);
    expect((await sent.json()).code).toBe('QUOTA_EXCEEDED');

    // An editor adding to Ann's project fills Ann's storage, and is told so.
    const invite = await t.call('POST', `/api/projects/${pid}/invites`, { cookie: ann, body: { email: 'bob@example.com', role: 'editor' } });
    await t.call('POST', `/api/invites/${invite.json.inviteLink.split('/invite/')[1]}/accept`, { cookie: bob });
    const theirs = await upload(t, bob, pid, 500);
    expect(theirs.json.code).toBe('QUOTA_EXCEEDED');
    expect(theirs.json.error).toMatch(/owner of this project/);

    // Handing the project to Bob moves its images to his storage.
    const bobId = (await t.call('GET', '/api/me', { cookie: bob })).json.user.id;
    expect((await t.call('POST', `/api/projects/${pid}/transfer`, { cookie: ann, body: { userId: bobId } })).status).toBe(200);
    expect((await t.call('GET', '/api/me/storage', { cookie: ann })).json.use.images).toBe(0);
    expect((await t.call('GET', '/api/me/storage', { cookie: bob })).json.use.images).toBeGreaterThan(600 * 1024);
    expect((await upload(t, ann, await project(t, ann, 'Fresh'), 500)).status).toBe(201);

    // Lot 12: a deleted project counts until it is removed for good, which its owner can do now.
    expect((await t.call('DELETE', `/api/projects/${pid}`, { cookie: bob })).status).toBe(200);
    const kept = (await t.call('GET', '/api/me/storage', { cookie: bob })).json.use;
    expect(kept.images).toBeGreaterThan(600 * 1024);
    expect(kept).toMatchObject({ deletedProjects: 1 });
    expect(kept.deleted).toBeGreaterThan(600 * 1024);
    expect(fs.existsSync(path.join(t.config.dataDir, 'uploads', pid))).toBe(true);
    // Only your own deleted projects: Ann's purge leaves Bob's alone.
    expect((await t.call('POST', '/api/me/storage/purge', { cookie: ann })).json).toEqual({ projects: 0 });
    expect((await t.call('POST', '/api/me/storage/purge', { cookie: bob })).json).toEqual({ projects: 1 });
    expect((await t.call('GET', '/api/me/storage', { cookie: bob })).json.use).toMatchObject({ images: 0, deleted: 0, deletedProjects: 0 });
    expect(t.sql('select count(*) from project where id = ?', pid)).toBe(0);
    expect(fs.existsSync(path.join(t.config.dataDir, 'uploads', pid))).toBe(false);
  });

  it('counts an import into a new project, and frees a piece\'s storage when it is unpublished', async () => {
    const t = await setup({ QUOTA_MB: '1' });
    const ann = (await t.signUp('ann@example.com', 'Ann')).cookie;
    const pid = await project(t, ann, 'Pictures');
    const img = await upload(t, ann, pid, 400);
    expect(img.status).toBe(201);

    // A published piece's files count, and stop counting once it is unpublished.
    await t.call('POST', `/api/projects/${pid}/ops`, { cookie: ann, body: { since: 0, ops: [
      { id: 'o1', op: { op: 'addTopic', topic: { id: 't-findings', title: 'Findings' } } },
      { id: 'o2', op: { op: 'addCapsule', capsule: { id: 'c-map', title: 'A map', type: 'figure', topic: 't-findings', image: img.json.ref, text: 'The map.' } } },
    ] } });
    const version = (await t.call('GET', `/api/projects/${pid}`, { cookie: ann })).json.version;
    const put = await t.call('PUT', `/api/projects/${pid}/publication`, { cookie: ann, body: { audience: 'link', charts: [], boardVersion: version } });
    expect(put.json.error ?? put.status).toBe(200);
    const live = (await t.call('GET', '/api/me/storage', { cookie: ann })).json.use;
    expect(live.publications).toBeGreaterThan(400 * 1024);
    expect((await t.call('DELETE', `/api/projects/${pid}/publication`, { cookie: ann })).status).toBe(200);
    expect(t.sql('select files_size from publication')).toBe(0);
    expect((await t.call('GET', '/api/me/storage', { cookie: ann })).json.use.publications).toBe(0);

    // Close to the quota, an import into a new project is something new: refused.
    expect((await upload(t, ann, pid, 560)).status).toBe(201);
    const capsules = Array.from({ length: 30 }, (_, i) => ({ title: `Note ${i}`, type: 'idea', detail: 'x'.repeat(5000) }));
    const imported = await t.call('POST', '/api/import', { cookie: ann, body: { target: { kind: 'new-project', title: 'Big import' }, topics: [], sources: [], capsules } });
    expect(imported.json.code).toBe('QUOTA_EXCEEDED');
    expect(t.sql("select count(*) from project where title = 'Big import'")).toBe(0);
  });

  it('has no quota with QUOTA_MB=0', async () => {
    const t = await setup({ QUOTA_MB: '0' });
    const ann = (await t.signUp('ann@example.com')).cookie;
    expect((await t.call('GET', '/api/me/storage', { cookie: ann })).json.quota).toBeNull();
    expect((await t.call('GET', '/api/config')).json.quota).toBeNull();
  });
});

describe('abuse limits (lot 12)', () => {
  /** A batch of board changes carrying about `kb` kilobytes of text. */
  const ops = (n: number, kb: number) => Array.from({ length: kb / 10 }, (_, i) => ({
    id: `o${n}-${i}`, op: { op: 'addCapsule', capsule: { id: `c-${n}-${i}`, title: `Note ${i}`, topic: 'inbox', detail: 'x'.repeat(10_000) } },
  }));

  it('holds an account to its hour of writing, across the board, comments and sources', async () => {
    // About 100 KB an hour: the first batch takes about 101 KB of it.
    const t = await setup({ WRITE_MB_PER_HOUR: '0.1' });
    const ann = (await t.signUp('ann@example.com', 'Ann')).cookie;
    const bob = (await t.signUp('bob@example.com', 'Bob')).cookie;
    const pid = await project(t, ann, 'Notes');
    const first = await t.call('POST', `/api/projects/${pid}/ops`, { cookie: ann, body: { since: 0, ops: ops(1, 100) } });
    expect(first.status).toBe(200);
    const over = await t.call('POST', `/api/projects/${pid}/ops`, { cookie: ann, body: { since: 0, ops: ops(2, 60) } });
    expect(over.status).toBe(429);
    expect(over.json.code).toBe('WRITE_LIMIT');
    expect(Number(over.res.headers.get('retry-after'))).toBeGreaterThan(3000);
    // Nothing of the refused batch was written.
    expect(t.sql("select count(*) from op_log where op like '%c-2-%'")).toBe(0);
    // The same hour covers comments and sources.
    const comment = await t.call('POST', `/api/projects/${pid}/comments`, { cookie: ann, body: { capsuleId: 'c-1-0', body: 'y'.repeat(4000) } });
    expect(comment.json.code).toBe('WRITE_LIMIT');
    const source = await t.call('POST', '/api/sources', { cookie: ann, body: { source: { title: 'A book', note: 'z'.repeat(10_000) } } });
    expect(source.json.code).toBe('WRITE_LIMIT');
    // Small writes still fit in what is left, and someone else has their own hour.
    expect((await t.call('POST', `/api/projects/${pid}/comments`, { cookie: ann, body: { capsuleId: 'c-1-0', body: 'Fine.' } })).status).toBe(201);
    const theirs = await project(t, bob, 'Theirs');
    expect((await t.call('POST', `/api/projects/${theirs}/ops`, { cookie: bob, body: { since: 0, ops: ops(3, 60) } })).status).toBe(200);
  });

  it('refuses changes well over the quota until space is freed, deleted projects included', async () => {
    const t = await setup({ QUOTA_MB: '1' });
    const ann = (await t.signUp('ann@example.com', 'Ann')).cookie;
    const bob = (await t.signUp('bob@example.com', 'Bob')).cookie;
    const annId = (await t.call('GET', '/api/me', { cookie: ann })).json.user.id;
    const mine = await project(t, ann, 'Mine');
    expect((await upload(t, ann, mine, 600)).status).toBe(201);
    // Bob hands Ann a project with a large image: a transfer is not refused, so Ann ends up
    // well over her quota (1.2 MB of 1 MB).
    const given = await project(t, bob, 'Given');
    expect((await upload(t, bob, given, 600)).status).toBe(201);
    const invite = await t.call('POST', `/api/projects/${given}/invites`, { cookie: bob, body: { email: 'ann@example.com', role: 'editor' } });
    await t.call('POST', `/api/invites/${invite.json.inviteLink.split('/invite/')[1]}/accept`, { cookie: ann });
    expect((await t.call('POST', `/api/projects/${given}/transfer`, { cookie: bob, body: { userId: annId } })).status).toBe(200);

    const change = { since: 0, ops: [{ id: 'o1', op: { op: 'addTopic', topic: { id: 't-more', title: 'More' } } }] };
    const refused = await t.call('POST', `/api/projects/${mine}/ops`, { cookie: ann, body: change });
    expect(refused.status).toBe(413);
    expect(refused.json.code).toBe('QUOTA_EXCEEDED');
    expect(refused.json.error).toMatch(/changes are not saved.*deleted projects for good/);
    expect((await t.call('POST', '/api/sources', { cookie: ann, body: { source: { title: 'A book' } } })).json.code).toBe('QUOTA_EXCEEDED');
    // Bob, now an editor of Ann's project, is told whose storage is full.
    const asBob = await t.call('POST', `/api/projects/${given}/ops`, { cookie: bob, body: change });
    expect(asBob.json.error).toMatch(/owner of this project/);

    // Deleting a project does not free its space; removing it for good does, at once.
    expect((await t.call('DELETE', `/api/projects/${given}`, { cookie: ann })).status).toBe(200);
    expect((await t.call('POST', `/api/projects/${mine}/ops`, { cookie: ann, body: change })).json.code).toBe('QUOTA_EXCEEDED');
    expect((await t.call('POST', '/api/me/storage/purge', { cookie: ann })).json).toEqual({ projects: 1 });
    expect((await t.call('POST', `/api/projects/${mine}/ops`, { cookie: ann, body: change })).status).toBe(200);
  });

  it('counts comments and AI chats for the project\'s owner, and source entries for the library\'s', async () => {
    const t = await setup({ QUOTA_MB: '1' });
    const ann = (await t.signUp('ann@example.com', 'Ann')).cookie;
    const pid = await project(t, ann, 'Notes');
    await t.call('POST', `/api/projects/${pid}/ops`, { cookie: ann, body: { since: 0, ops: [
      { id: 'o1', op: { op: 'addCapsule', capsule: { id: 'c-1', title: 'One', topic: 'inbox' } } },
    ] } });
    const before = (await t.call('GET', '/api/me/storage', { cookie: ann })).json.use;
    expect((await t.call('POST', `/api/projects/${pid}/comments`, { cookie: ann, body: { capsuleId: 'c-1', body: 'c'.repeat(3000) } })).status).toBe(201);
    expect((await t.call('POST', '/api/sources', { cookie: ann, body: { source: { title: 'A book', note: 'n'.repeat(5000) } } })).status).toBe(201);
    const after = (await t.call('GET', '/api/me/storage', { cookie: ann })).json.use;
    expect(after.boards - before.boards).toBe(3000);
    expect(after.documents - before.documents).toBeGreaterThanOrEqual(5000);
  });

  it('lets one of two uploads sent at once through when only one fits', async () => {
    const t = await setup({ QUOTA_MB: '1' });
    const ann = (await t.signUp('ann@example.com', 'Ann')).cookie;
    const pid = await project(t, ann, 'Pictures');
    const both = await Promise.all([upload(t, ann, pid, 600), upload(t, ann, pid, 600)]);
    expect(both.map((r) => r.status).sort()).toEqual([201, 413]);
    expect(t.sql('select count(*) from upload')).toBe(1);
  });

  it('refuses an account that has not accepted the terms, except to read and accept them', async () => {
    const t = await setup({ OPERATOR_NAME: 'Jo Example', OPERATOR_EMAIL: 'jo@example.com' });
    const ann = (await t.signUp('ann@example.com')).cookie;
    const refused = await t.call('GET', '/api/projects', { cookie: ann });
    expect(refused.status).toBe(403);
    expect(refused.json.code).toBe('TERMS_NOT_ACCEPTED');
    expect((await t.call('POST', '/api/projects', { cookie: ann, body: { title: 'Early' } })).json.code).toBe('TERMS_NOT_ACCEPTED');
    // What the terms screen needs, and the way out with one's data, stay open.
    expect((await t.call('GET', '/api/me', { cookie: ann })).json.user.termsAccepted).toBe(false);
    expect((await t.call('GET', '/api/config', { cookie: ann })).status).toBe(200);
    expect((await t.call('GET', '/api/me/export', { cookie: ann })).status).toBe(200);
    expect((await t.call('GET', '/api/me/storage', { cookie: ann })).status).toBe(200);
    expect((await t.call('POST', '/api/me/storage/purge', { cookie: ann })).status).toBe(200);
    expect((await t.call('GET', '/api/apps', { cookie: ann })).status).toBe(200);
    expect((await t.call('GET', '/api/health', { cookie: ann })).status).toBe(200);
    // Someone signed out is left to each route's own rule.
    expect((await t.call('GET', '/api/projects')).json.code).toBe('SIGN_IN_REQUIRED');
    expect((await t.call('POST', '/api/me/terms', { cookie: ann, body: { version: '2026-12' } })).status).toBe(200);
    expect((await t.call('GET', '/api/projects', { cookie: ann })).status).toBe(200);
  });
});

describe('sign-ups and the mail they send', () => {
  it('closes open sign-up at MAX_USERS, except for invited people', async () => {
    const t = await setup({ MAX_USERS: '2' });
    const ann = (await t.signUp('ann@example.com')).cookie;
    expect((await t.signUp('bob@example.com')).status).toBe(200);
    const full = await t.signUp('cat@example.com');
    expect(full.status).toBe(403);
    expect(full.body.message).toMatch(/not taking new accounts/);
    const pid = await project(t, ann, 'Shared');
    await t.call('POST', `/api/projects/${pid}/invites`, { cookie: ann, body: { email: 'dan@example.com', role: 'viewer' } });
    expect((await t.signUp('dan@example.com')).status).toBe(200);
  });

  it('limits the emails to one address per visitor and in all, once they really go out', async () => {
    const limits = new MailLimits();
    const now = Date.now();
    // One visitor: 3 an hour for an address, others unaffected.
    expect([1, 2, 3, 4].map(() => limits.allow('Ann@Example.com', '203.0.113.1', now))).toEqual([true, true, true, false]);
    expect(limits.allow('bob@example.com', '203.0.113.1', now)).toBe(true);
    // Someone else asking for Ann still gets hers: one visitor cannot lock her out.
    expect(limits.allow('ann@example.com', '198.51.100.7', now)).toBe(true);
    // 20 an hour in all, however many visitors ask; an hour later, again.
    for (let i = 0; i < 30; i++) limits.allow('ann@example.com', `192.0.2.${i}`, now);
    expect(limits.allow('ann@example.com', '198.51.100.8', now)).toBe(false);
    expect(limits.allow('ann@example.com', '198.51.100.8', now + 3600_001)).toBe(true);

    // Printed in the terminal (no SMTP_URL), they reach nobody: no limit, and the answer is
    // the same either way.
    const t = await setup();
    await t.signUp('ann@example.com');
    for (let i = 0; i < 7; i++) {
      expect((await t.call('POST', '/api/auth/sign-in/magic-link', { body: { email: 'ann@example.com', callbackURL: '/' } })).status).toBe(200);
    }
    expect(t.mails().filter((m) => m.to === 'ann@example.com' && /sign-in link/.test(m.subject))).toHaveLength(7);
  });
});

describe('reports, removal and suspension', () => {
  it('lets anyone report a page, tells the operator, and lets them remove and restore it', async () => {
    const t = await setup({ ADMIN_EMAILS: 'admin@example.com' });
    await t.signUp('admin@example.com', 'Admin');
    const admin = await t.signInWithLink('admin@example.com');
    const ann = (await t.signUp('ann@example.com', 'Ann')).cookie;
    const { pid, url, id, path } = await published(t, ann, 'Rents in Lyon');
    expect((await page(t, path)).html).toContain(`/report/${id}`);

    const report = (body: Record<string, unknown>, cookie?: string) => t.call('POST', '/api/reports', { cookie, body });
    expect((await report({ page: url, reason: 'nonsense' })).json.code).toBe('INVALID_REQUEST');
    expect((await report({ page: url, reason: 'other' })).json.error).toMatch(/details/);
    expect((await report({ page: 'https://elsewhere.example/a/zzzzzzzzzzzz-x', reason: 'spam' })).json.code).toBe('NOT_FOUND');
    const sent = await report({ page: url, reason: 'privacy', details: 'It names my neighbour.', email: 'Reader@Example.com' });
    expect(sent.status).toBe(201);
    const alert = t.mails().find((m) => m.to === 'admin@example.com' && m.subject !== 'Your paperclip sign-in link');
    expect(alert?.subject).toBe('A page was reported on paperclip');
    expect(alert?.text).toContain('Rents in Lyon');
    expect(alert?.text).toContain('It names my neighbour.');

    // Only the operator sees the reports.
    expect((await t.call('GET', '/api/admin/reports')).status).toBe(401);
    expect((await t.call('GET', '/api/admin/reports', { cookie: ann })).json.code).toBe('ADMIN_ONLY');
    const open = (await t.call('GET', '/api/admin/reports', { cookie: admin })).json.reports;
    expect(open).toHaveLength(1);
    expect(open[0]).toMatchObject({
      reason: 'privacy', details: 'It names my neighbour.', email: 'reader@example.com', resolvedAt: null,
      page: { id, title: 'Rents in Lyon', url, state: 'up', owner: { name: 'Ann', email: 'ann@example.com', suspended: false } },
    });

    // Removed: the page says so, its owner cannot publish it again, and the report is closed.
    expect((await t.call('POST', `/api/admin/pages/${id}/remove`, { cookie: admin })).status).toBe(200);
    const gone = await page(t, path);
    expect(gone.status).toBe(410);
    expect(gone.html).toContain('This page was removed');
    expect((await t.call('GET', '/api/admin/reports', { cookie: admin })).json.reports).toEqual([]);
    const closed = (await t.call('GET', '/api/admin/reports?all=true', { cookie: admin })).json.reports[0];
    expect(closed).toMatchObject({ resolution: 'removed', page: { state: 'removed' } });
    const status = (await t.call('GET', `/api/projects/${pid}/publication`, { cookie: ann })).json.publication;
    expect(status).toMatchObject({ live: false, removed: true });
    const version = (await t.call('GET', `/api/projects/${pid}`, { cookie: ann })).json.version;
    const again = await t.call('PUT', `/api/projects/${pid}/publication`, { cookie: ann, body: { audience: 'link', charts: [], boardVersion: version } });
    expect(again.json.code).toBe('PAGE_REMOVED');
    expect((await report({ page: url, reason: 'spam' })).json.code).toBe('NOT_FOUND');

    // Restored: the same page is back.
    expect((await t.call('POST', `/api/admin/pages/${id}/restore`, { cookie: admin })).status).toBe(200);
    expect((await page(t, path)).status).toBe(200);
    expect((await t.call('POST', `/api/admin/pages/${id}/restore`, { cookie: admin })).json.code).toBe('NOT_FOUND');

    // A dismissed report leaves the page up.
    await report({ page: url, reason: 'spam' });
    const second = (await t.call('GET', '/api/admin/reports', { cookie: admin })).json.reports[0];
    expect((await t.call('POST', `/api/admin/reports/${second.id}/dismiss`, { cookie: admin })).status).toBe(200);
    expect((await t.call('POST', `/api/admin/reports/${second.id}/dismiss`, { cookie: admin })).json.code).toBe('NOT_FOUND');
    expect((await page(t, path)).status).toBe(200);

    // Five reports an hour from one address, the refused ones included: this is the fifth.
    expect((await report({ page: url, reason: 'spam' })).status).toBe(201);
    const limited = await report({ page: url, reason: 'spam' });
    expect(limited.status).toBe(429);
    expect(limited.json.code).toBe('RATE_LIMITED');
  });

  it('keeps a friends\' page hidden from everyone else, reported or removed', async () => {
    const t = await setup({ ADMIN_EMAILS: 'admin@example.com' });
    await t.signUp('admin@example.com', 'Admin');
    const admin = await t.signInWithLink('admin@example.com');
    const ann = (await t.signUp('ann@example.com', 'Ann')).cookie;
    const bob = (await t.signUp('bob@example.com', 'Bob')).cookie;
    const eve = (await t.signUp('eve@example.com', 'Eve')).cookie;
    const { pid, id, path } = await published(t, ann, 'For friends');
    const version = (await t.call('GET', `/api/projects/${pid}`, { cookie: ann })).json.version;
    expect((await t.call('PUT', `/api/projects/${pid}/publication`, { cookie: ann, body: { audience: 'friends', charts: [], boardVersion: version } })).status).toBe(200);
    await t.call('POST', '/api/friends/requests', { cookie: ann, body: { email: 'bob@example.com' } });
    const request = (await t.call('GET', '/api/friends', { cookie: bob })).json.incoming[0];
    expect((await t.call('POST', `/api/friends/requests/${request.id}/accept`, { cookie: bob })).status).toBe(200);
    const read = async (cookie: string) => (await t.request(path, { headers: { cookie } })).status;
    const listed = async () => (await t.call('GET', '/api/publications/friends', { cookie: bob })).json.articles.length;
    expect(await listed()).toBe(1);

    // Eve cannot read it, so she cannot report it either: the same 404 as no page at all.
    const byEve = await t.call('POST', '/api/reports', { cookie: eve, body: { page: id, reason: 'spam' } });
    expect(byEve.status).toBe(404);
    expect(byEve.json.code).toBe('NOT_FOUND');
    expect((await t.call('POST', '/api/reports', { cookie: bob, body: { page: id, reason: 'spam' } })).status).toBe(201);

    // Removed, it tells Bob so, and Eve still nothing.
    expect((await t.call('POST', `/api/admin/pages/${id}/remove`, { cookie: admin })).status).toBe(200);
    expect(await read(bob)).toBe(410);
    expect(await listed()).toBe(0);
    expect(await read(eve)).toBe(404);
    expect(await (await t.request(path, { headers: { cookie: eve } })).text()).not.toContain('removed');
  });

  it('suspends an account: signed out, kept out, its pages removed; and lets it back in', async () => {
    const t = await setup({ ADMIN_EMAILS: 'admin@example.com' });
    await t.signUp('admin@example.com', 'Admin');
    const admin = await t.signInWithLink('admin@example.com');
    const bob = (await t.signUp('bob@example.com', 'Bob')).cookie;
    const { path } = await published(t, bob, 'Spam');
    const bobId = (await t.call('GET', '/api/me', { cookie: bob })).json.user.id;
    const adminId = (await t.call('GET', '/api/me', { cookie: admin })).json.user.id;

    expect((await t.call('POST', `/api/admin/accounts/${adminId}/suspend`, { cookie: admin, body: {} })).json.code).toBe('INVALID_REQUEST');
    expect((await t.call('POST', `/api/admin/accounts/${bobId}/suspend`, { cookie: bob, body: {} })).json.code).toBe('ADMIN_ONLY');
    const done = await t.call('POST', `/api/admin/accounts/${bobId}/suspend`, { cookie: admin, body: { reason: 'Spam pages' } });
    expect(done.json).toEqual({ pagesRemoved: 1 });

    expect((await t.call('GET', '/api/me', { cookie: bob })).status).toBe(401);
    expect((await page(t, path)).status).toBe(410);
    const signIn = await t.call('POST', '/api/auth/sign-in/email', { body: { email: 'bob@example.com', password: 'correct horse battery' } });
    expect(signIn.status).toBe(403);
    expect(signIn.json.message).toMatch(/suspended/);
    const listed = (await t.call('GET', '/api/admin/accounts?q=BOB', { cookie: admin })).json;
    expect(listed.accounts).toHaveLength(1);
    expect(listed.accounts[0]).toMatchObject({ email: 'bob@example.com', projects: 1, suspension: { reason: 'Spam pages' } });

    expect((await t.call('POST', `/api/admin/accounts/${bobId}/unsuspend`, { cookie: admin })).status).toBe(200);
    expect((await t.call('POST', '/api/auth/sign-in/email', { body: { email: 'bob@example.com', password: 'correct horse battery' } })).status).toBe(200);
    // The pages stay removed until the operator restores them.
    expect((await page(t, path)).status).toBe(410);
  });

  it('gives the operator the server at a glance', async () => {
    const t = await setup({ ADMIN_EMAILS: 'admin@example.com', MAX_USERS: '50' });
    // An address in ADMIN_EMAILS is not enough, even without SMTP: someone could sign up with
    // it first. Signing in with the link printed in the log confirms it.
    const unconfirmed = (await t.signUp('admin@example.com')).cookie;
    expect((await t.call('GET', '/api/me', { cookie: unconfirmed })).json.user.admin).toBe(false);
    expect((await t.call('GET', '/api/admin/overview', { cookie: unconfirmed })).json.code).toBe('ADMIN_ONLY');
    const admin = await t.signInWithLink('admin@example.com');
    expect((await t.call('GET', '/api/me', { cookie: admin })).json.user.admin).toBe(true);
    const ann = (await t.signUp('ann@example.com')).cookie;
    expect((await t.call('GET', '/api/me', { cookie: ann })).json.user.admin).toBe(false);
    await project(t, ann, 'One');
    await t.call('DELETE', `/api/projects/${await project(t, ann, 'Two')}`, { cookie: ann });
    const o = (await t.call('GET', '/api/admin/overview', { cookie: admin })).json;
    expect(o).toMatchObject({
      accounts: 2, suspended: 0, projects: 1, deletedProjects: 1, openReports: 0,
      limits: { quota: 1000 * 1024 * 1024, maxUsers: 50, signup: 'open', publishing: true },
    });
    expect(o.storage.total).toBeGreaterThan(0);
    expect(o.disk.free).toBeGreaterThan(0);
  });
});

describe('the terms', () => {
  it('asks nobody to accept terms on a server that names no operator', async () => {
    const t = await setup();
    const ann = (await t.signUp('ann@example.com')).cookie;
    expect((await t.call('GET', '/api/config')).json.terms).toBeNull();
    expect((await t.call('GET', '/api/me', { cookie: ann })).json.user.termsAccepted).toBe(true);
  });

  it('records that someone accepted the current terms, and asks again when they change', async () => {
    const t = await setup({ OPERATOR_NAME: 'Jo Example', OPERATOR_EMAIL: 'jo@example.com' });
    const config = (await t.call('GET', '/api/config')).json;
    expect(config.terms).toEqual({ version: '2026-12', operator: 'Jo Example', email: 'jo@example.com', termsUrl: null, privacyUrl: null });
    expect(config.sourceUrl).toMatch(/^https:\/\//);
    const ann = (await t.signUp('ann@example.com')).cookie;
    expect((await t.call('GET', '/api/me', { cookie: ann })).json.user.termsAccepted).toBe(false);
    expect((await t.call('POST', '/api/me/terms', { cookie: ann, body: { version: '2020-01' } })).json.code).toBe('INVALID_REQUEST');
    expect((await t.call('POST', '/api/me/terms', { cookie: ann, body: { version: '2026-12' } })).status).toBe(200);
    expect((await t.call('POST', '/api/me/terms', { cookie: ann, body: { version: '2026-12' } })).status).toBe(200);
    expect((await t.call('GET', '/api/me', { cookie: ann })).json.user.termsAccepted).toBe(true);
    expect(t.sql('select count(*) from terms_acceptance')).toBe(1);

    const own = await setup({ TERMS_URL: 'https://example.org/terms', TERMS_VERSION: '3' });
    expect((await own.call('GET', '/api/config')).json.terms).toMatchObject({ version: '3', termsUrl: 'https://example.org/terms' });
  });
});

describe('monitoring', () => {
  it('answers an uptime check with the database and the disk', async () => {
    const t = await setup();
    const r = await t.call('GET', '/api/health/ready');
    expect(r.status).toBe(200);
    expect(r.json.ok).toBe(true);
    expect(r.json.diskFree).toBeGreaterThan(0);
  });

  it('answers 503 DATABASE_BUSY when SQLite kept its lock, so clients try again', () => {
    const busy = Object.assign(new Error('database is locked'), { code: 'SQLITE_BUSY' });
    expect(toErrorResponse(new QueryFailedError('update project', [], busy))).toEqual({ status: 503, body: { error: 'The server is busy. Try again in a moment.', code: 'DATABASE_BUSY' } });
    expect(toErrorResponse(new Error('other')).status).toBe(500);
  });
});

describe('backups, restores and the purge', () => {
  it('backs up while running, links unchanged files, keeps the last few, and restores into a working server', async () => {
    const t = await setup({ BACKUP_KEEP: '2' });
    const ann = (await t.signUp('ann@example.com', 'Ann')).cookie;
    const pid = await project(t, ann, 'Kept safe');
    expect((await upload(t, ann, pid, 2)).status).toBe(201);

    const first = await backup(t.config, new Date('2026-12-01T03:00:00Z'));
    expect(first.files).toBe(1);
    expect(fs.existsSync(path.join(first.dir, 'paperclip.db'))).toBe(true);
    expect(JSON.parse(fs.readFileSync(path.join(first.dir, 'backup.json'), 'utf8'))).toMatchObject({ format: 1, files: 1 });
    const second = await backup(t.config, new Date('2026-12-02T03:00:00Z'));
    expect(second.linked).toBe(1);
    const third = await backup(t.config, new Date('2026-12-03T03:00:00Z'));
    expect(third.removed).toEqual([first.dir]);
    expect(listBackups(t.config.backupDir)).toEqual([second.dir, third.dir]);

    // Into an empty data folder. A second restore there moves the first aside, never deletes it.
    const dataDir = fs.mkdtempSync(path.join(os.tmpdir(), 'paperclip-restore-'));
    const fresh = { ...t.config, dataDir, databaseFile: path.join(dataDir, 'paperclip.db') };
    expect(await restore(fresh, second.dir, { replace: false })).toEqual({ movedAside: null });
    await expect(restore(fresh, third.dir, { replace: false })).rejects.toThrow(/--replace/);
    const moved = await restore(fresh, third.dir, { replace: true, now: new Date('2026-12-04T00:00:00Z') });
    expect(moved.movedAside).toBe(path.join(dataDir, 'before-restore-2026-12-04T00-00-00-000Z'));
    expect(fs.existsSync(path.join(moved.movedAside!, 'paperclip.db'))).toBe(true);

    // A server on it: the same account (its session too), project and image.
    const back = await setup({ DATA_DIR: dataDir });
    const list = await back.call('GET', '/api/projects', { cookie: ann });
    expect(list.json.projects.map((p: { title: string }) => p.title)).toEqual(['Kept safe']);
    const image = (await back.call('GET', `/api/projects/${pid}`, { cookie: ann })).json;
    expect(image.project.title).toBe('Kept safe');
    const fileId = back.sql('select id from upload where project_id = ?', pid) as string;
    expect((await back.request(`/api/projects/${pid}/files/${fileId}`, { headers: { cookie: ann } })).status).toBe(200);
    fs.rmSync(dataDir, { recursive: true, force: true });
  });

  it('purges projects deleted long enough ago, with their files', async () => {
    const t = await setup();
    const ann = (await t.signUp('ann@example.com')).cookie;
    const gone = await project(t, ann, 'Gone');
    const live = await project(t, ann, 'Live');
    for (const pid of [gone, live]) expect((await upload(t, ann, pid, 1)).status).toBe(201);
    await t.call('DELETE', `/api/projects/${gone}`, { cookie: ann });
    const purge = (daysFromNow: number) => t.get(CommandBus).execute(new PurgeDeletedProjectsCommand(30, new Date(Date.now() + daysFromNow * 86_400_000)));
    // Deleted today: kept for 30 days.
    expect((await purge(20)).projects).toBe(0);
    expect(t.sql('select count(*) from project')).toBe(2);
    expect((await purge(40)).projects).toBe(1);
    expect(t.sql('select count(*) from project')).toBe(1);
    expect(t.sql('select count(*) from upload')).toBe(1);
    expect(fs.existsSync(path.join(t.dataDir, 'uploads', gone))).toBe(false);
    expect(fs.existsSync(path.join(t.dataDir, 'uploads', live))).toBe(true);
    expect((await purge(40)).projects).toBe(0);

    // Folders no row points to are swept, unless they changed in the last hour (a first
    // publish writes its files before its row).
    const orphan = path.join(t.dataDir, 'published', 'oldorphan123');
    const fresh = path.join(t.dataDir, 'published', 'neworphan123');
    for (const dir of [orphan, fresh]) fs.mkdirSync(dir, { recursive: true });
    const old = new Date(Date.now() - 2 * 3600_000);
    fs.utimesSync(orphan, old, old);
    expect((await purge(0)).folders).toBe(1);
    expect(fs.existsSync(orphan)).toBe(false);
    expect(fs.existsSync(fresh)).toBe(true);
  });
});
