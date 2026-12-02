// Starts a real API server on a free port, over real HTTP, for the end-to-end tests. The test
// files only talk to it through these helpers, so the same assertions hold whichever server
// implementation answers.

import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import type { AddressInfo } from 'node:net';
import { afterAll } from 'vitest';
import { serve } from '@hono/node-server';
import { createContext } from '../src/server/context.ts';
import { loadConfig } from '../src/server/config.ts';
import { migrate } from '../src/server/migrations.ts';

/** The origin the browser would send. Same-origin checks compare against it. */
export const APP = 'http://localhost:5173';

const running: (() => Promise<void>)[] = [];
afterAll(async () => {
  await Promise.all(running.splice(0).map((stop) => stop()));
});

export async function setup(env: Record<string, string> = {}) {
  const dataDir = fs.mkdtempSync(path.join(os.tmpdir(), 'paperclip-test-'));
  const config = loadConfig({ DATA_DIR: dataDir, APP_URL: APP, AUTH_SECRET: 'test-secret-test-secret-test-secret', ...env });
  const ctx = createContext({ config, dbFile: ':memory:', testing: true });
  await migrate(ctx.db, ctx.authOptions);

  const server = serve({ fetch: ctx.app.fetch, port: 0, hostname: '127.0.0.1' });
  await new Promise<void>((resolve) => server.once('listening', () => resolve()));
  const base = `http://127.0.0.1:${(server.address() as AddressInfo).port}`;
  running.push(() => new Promise<void>((resolve) => {
    server.close(() => resolve());
    ctx.db.close();
  }));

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

  return {
    call,
    signUp,
    request,
    dataDir,
    /** The emails sent so far, oldest first (no SMTP in tests). */
    mails: () => ctx.mailer.sent,
    /** Listens to a project's live events, as an open board would. */
    subscribe: (projectId: string, fn: (e: { type: string }) => void) => ctx.hub.subscribe(projectId, fn),
    /** The first column of the first row of a read-only query. */
    sql: (query: string, ...params: unknown[]) => ctx.db.prepare(query).pluck().get(...params),
    /** Runs the migrations again and reports what changed. */
    migrate: () => migrate(ctx.db, ctx.authOptions),
  };
}
