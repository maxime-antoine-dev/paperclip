// Reads the environment once. Every variable is optional: with none set, paperclip runs on
// http://localhost with a SQLite file in ./data and prints emails to the terminal.

import fs from 'node:fs';
import path from 'node:path';
import crypto from 'node:crypto';

export type Config = {
  production: boolean;
  port: number;
  host: string;
  /** The URL people open in their browser. Links in emails point here. */
  appUrl: string;
  dataDir: string;
  /** The SQLite file, inside dataDir unless DATABASE_FILE says otherwise. */
  databaseFile: string;
  secret: string;
  smtpUrl: string | null;
  mailFrom: string;
  /** "open": anyone can create an account. "invite-only": only emails with a pending invite. */
  signup: 'open' | 'invite-only';
  /** Addresses (or "@domain.com") that may always create an account, e.g. the admin of an invite-only server. */
  allowedEmails: string[];
  github: { clientId: string; clientSecret: string } | null;
  google: { clientId: string; clientSecret: string } | null;
  maxUploadBytes: number;
  /** Largest document a library source can hold (lot 2): PDFs and books run larger than images. */
  maxDocumentBytes: number;
  /** True behind a reverse proxy that sets X-Forwarded-For (nginx, Caddy, Fly, Railway...). */
  trustProxy: boolean;
  /** True in the test suite: no rate limits on sign-in, no emails printed. */
  testing: boolean;
};

/** The injection token of the Config. */
export const CONFIG = Symbol('CONFIG');

function pair(id: string | undefined, secret: string | undefined) {
  return id && secret ? { clientId: id, clientSecret: secret } : null;
}

/** A secret kept in the data folder, so a fresh clone works without configuration. */
function localSecret(dataDir: string): string {
  const file = path.join(dataDir, 'secret');
  try {
    return fs.readFileSync(file, 'utf8').trim();
  } catch {
    const s = crypto.randomBytes(32).toString('base64url');
    fs.mkdirSync(dataDir, { recursive: true });
    fs.writeFileSync(file, `${s}\n`, { mode: 0o600 });
    return s;
  }
}

export function loadConfig(env: NodeJS.ProcessEnv = process.env): Config {
  const production = env.NODE_ENV === 'production';
  const port = Number(env.PORT) || 8787;
  const dataDir = path.resolve(env.DATA_DIR || 'data');
  fs.mkdirSync(dataDir, { recursive: true });
  // In development the browser talks to Vite (5173), which forwards /api to this server.
  const appUrl = (env.APP_URL || (production ? `http://localhost:${port}` : 'http://localhost:5173')).replace(/\/+$/, '');
  return {
    production,
    port,
    host: env.HOST || (production ? '0.0.0.0' : 'localhost'),
    appUrl,
    dataDir,
    databaseFile: env.DATABASE_FILE === ':memory:' ? ':memory:' : path.resolve(dataDir, env.DATABASE_FILE || 'paperclip.db'),
    secret: env.AUTH_SECRET || env.BETTER_AUTH_SECRET || localSecret(dataDir),
    smtpUrl: env.SMTP_URL || null,
    mailFrom: env.MAIL_FROM || 'paperclip <no-reply@localhost>',
    signup: env.SIGNUP === 'invite-only' ? 'invite-only' : 'open',
    allowedEmails: (env.ALLOWED_EMAILS || '').split(',').map((e) => e.trim().toLowerCase()).filter(Boolean),
    github: pair(env.GITHUB_CLIENT_ID, env.GITHUB_CLIENT_SECRET),
    google: pair(env.GOOGLE_CLIENT_ID, env.GOOGLE_CLIENT_SECRET),
    maxUploadBytes: (Number(env.MAX_UPLOAD_MB) || 10) * 1024 * 1024,
    maxDocumentBytes: (Number(env.MAX_DOCUMENT_MB) || 30) * 1024 * 1024,
    trustProxy: env.TRUST_PROXY === 'true',
    testing: env.PAPERCLIP_TESTING === 'true',
  };
}
