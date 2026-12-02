// Starts the API on a free port, over real HTTP, for the end-to-end tests. The test files
// only talk to it through these helpers, so the same assertions hold whichever server
// implementation answers (they ran against the old Hono server first).

import 'reflect-metadata';
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import type { AddressInfo } from 'node:net';
import Database from 'better-sqlite3';
import { afterAll } from 'vitest';
import { createApp } from '../src/app.factory';
import { loadConfig } from '../src/config/config';
import { migrateDatabase } from '../src/database/migrate-database';
import { LiveEventsService } from '../src/live-events/live-events.service';
import { MailService } from '../src/mail/mail.service';

/** The origin the browser would send. Same-origin checks compare against it. */
export const APP = 'http://localhost:5173';

const running: (() => Promise<void>)[] = [];
afterAll(async () => {
  await Promise.all(running.splice(0).map((stop) => stop()));
});

export async function setup(env: Record<string, string> = {}) {
  const dataDir = fs.mkdtempSync(path.join(os.tmpdir(), 'paperclip-test-'));
  const config = loadConfig({ DATA_DIR: dataDir, APP_URL: APP, AUTH_SECRET: 'test-secret-test-secret-test-secret', PAPERCLIP_TESTING: 'true', ...env });
  // The server never migrates on boot, so the tests migrate first, as `npm run db:migrate` would.
  await migrateDatabase(config);
  const app = await createApp(config, { logger: ['error'] });
  await app.listen(0, '127.0.0.1');
  const base = `http://127.0.0.1:${(app.getHttpServer().address() as AddressInfo).port}`;
  const reader = new Database(config.databaseFile, { readonly: true });
  running.push(async () => {
    await app.close();
    reader.close();
    fs.rmSync(dataDir, { recursive: true, force: true });
  });

  /** A raw request to the server, for uploads and downloads. */
  const request = (url: string, init: RequestInit = {}) => fetch(`${base}${url}`, init);

  async function call(method: string, url: string, opts: { body?: unknown; cookie?: string; headers?: Record<string, string> } = {}) {
    const res = await request(url, {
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
    const res = await request('/api/auth/sign-up/email', {
      method: 'POST',
      headers: { origin: APP, 'content-type': 'application/json' },
      body: JSON.stringify({ email, password: 'correct horse battery', name }),
    });
    if (res.status !== 200) return { status: res.status, cookie: '', body: await res.json().catch(() => null) };
    return { status: 200, cookie: res.headers.getSetCookie().map((c) => c.split(';')[0]).join('; '), body: null };
  }

  /**
   * Signs in with a sign-in link, read from the printed emails, as the operator of a server
   * without SMTP does: it confirms the address. Answers the session cookie.
   */
  async function signInWithLink(email: string) {
    const before = app.get(MailService).sent.length;
    await call('POST', '/api/auth/sign-in/magic-link', { body: { email, callbackURL: '/' } });
    const mail = app.get(MailService).sent.slice(before).find((m) => m.to === email);
    const link = /https?:\/\/\S+magic-link\/verify\S+/.exec(mail?.text ?? '')?.[0];
    if (!link) throw new Error(`no sign-in link was sent to ${email}`);
    const u = new URL(link);
    const res = await request(`${u.pathname}${u.search}`, { redirect: 'manual' });
    return res.headers.getSetCookie().map((c) => c.split(';')[0]).join('; ');
  }

  return {
    call,
    signUp,
    signInWithLink,
    request,
    /** The server's own address (APP is the address people and tokens use). */
    base,
    dataDir,
    /** The emails sent so far, oldest first (no SMTP in tests). */
    mails: () => app.get(MailService).sent,
    /** Listens to a project's live events, as an open board would. */
    subscribe: (projectId: string, fn: (e: { type: string }) => void) => app.get(LiveEventsService).subscribe(projectId, fn),
    /** The first column of the first row of a read-only query. */
    sql: (query: string, ...params: unknown[]) => reader.prepare(query).pluck().get(...params),
    /** Runs the migrations again and reports what changed. */
    migrate: () => migrateDatabase(config),
    /** A provider of the running app, to test a rule no route reaches in this setup. */
    get: <T>(token: abstract new (...args: never[]) => T): T => app.get(token as never),
    config,
  };
}
