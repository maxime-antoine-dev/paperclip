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
  /**
   * Ollama on the operator's network (lot 3), offered to every account. Set by the operator
   * only: people cannot point the server at an address of their own.
   */
  ollamaUrl: string | null;
  /** Other addresses for the AI providers' APIs (a proxy, or a fake one in tests). */
  aiBaseUrls: { anthropic: string | null; openai: string | null; openrouter: string | null };
  /**
   * The address AI apps (Claude, ChatGPT) connect to over MCP (lot 3), or null when it is
   * off: OAuth needs the app on HTTPS, or on this machine (localhost) while developing.
   * MCP=off turns it off.
   */
  mcpUrl: string | null;
  /** Publishing pieces at a public address (lot 9). On unless PUBLISHING=off (off by default before lot 7). */
  publishing: boolean;
  /** Bytes each account may store (lot 7, QUOTA_MB, 1,000 by default); null: no quota (QUOTA_MB=0). */
  quotaBytes: number | null;
  /**
   * Bytes of board changes, comments, AI chat and source entries an account may send in an
   * hour (lot 12, WRITE_MB_PER_HOUR, 20 by default); null: no budget (WRITE_MB_PER_HOUR=0).
   */
  writeBytesPerHour: number | null;
  /** Accounts the server takes before open sign-up closes (lot 7, MAX_USERS); null: no limit. */
  maxUsers: number | null;
  /** Addresses that see the admin page (lot 7, ADMIN_EMAILS), lower case. */
  adminEmails: string[];
  /**
   * Who runs this server, for the terms, the privacy policy and the landing page (lot 7).
   * null on a server with no OPERATOR_NAME and no TERMS_URL: nobody is asked to accept terms.
   */
  terms: { version: string; operator: string; email: string; termsUrl: string | null; privacyUrl: string | null } | null;
  /** Where the source code of this server is (SOURCE_URL), which the AGPL asks a public server to offer. */
  sourceUrl: string;
  /** One JSON object per log line (LOG_FORMAT=json), for a log collector. */
  logJson: boolean;
  /** Where `npm run backup` writes (BACKUP_DIR, DATA_DIR/backups by default), and how many it keeps. */
  backupDir: string;
  backupKeep: number;
  /** Days a deleted project waits before `npm run purge` removes it for good (PURGE_AFTER_DAYS). */
  purgeAfterDays: number;
  /**
   * Where a published page loads its reader script from: the built files (/reader/reader.js),
   * or Vite's sources while developing (READER_ASSETS=dev, set by npm run dev).
   */
  readerAssets: 'built' | 'dev';
};

/** MCP's OAuth takes an HTTPS address, or plain HTTP on this machine only. */
function mcpUrlOf(appUrl: string, env: NodeJS.ProcessEnv): string | null {
  if (env.MCP === 'off') return null;
  const url = new URL(appUrl);
  const loopback = ['localhost', '127.0.0.1', '[::1]'].includes(url.hostname);
  if (url.protocol !== 'https:' && !(url.protocol === 'http:' && loopback)) return null;
  if (url.search || url.hash || url.username || url.password) return null;
  return `${appUrl}/api/mcp`;
}

/** The code paperclip is built from. A server running changed code points SOURCE_URL at its own. */
export const SOURCE_URL = 'https://github.com/maxime-antoine-dev/paperclip';

/** The version of the built-in terms and privacy policy: a new one asks everyone to accept again. */
export const BUILT_IN_TERMS = '2026-12';

const list = (v: string | undefined) => (v || '').split(',').map((e) => e.trim().toLowerCase()).filter(Boolean);

/** A public server names who runs it; then everyone accepts its terms once (lot 7). */
function termsOf(env: NodeJS.ProcessEnv): Config['terms'] {
  const termsUrl = env.TERMS_URL || null;
  if (!env.OPERATOR_NAME && !termsUrl) return null;
  return {
    version: env.TERMS_VERSION || (termsUrl ? '1' : BUILT_IN_TERMS),
    operator: env.OPERATOR_NAME || new URL(env.APP_URL || 'http://localhost').hostname,
    email: env.OPERATOR_EMAIL || '',
    termsUrl,
    privacyUrl: env.PRIVACY_URL || null,
  };
}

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
    allowedEmails: list(env.ALLOWED_EMAILS),
    github: pair(env.GITHUB_CLIENT_ID, env.GITHUB_CLIENT_SECRET),
    google: pair(env.GOOGLE_CLIENT_ID, env.GOOGLE_CLIENT_SECRET),
    maxUploadBytes: (Number(env.MAX_UPLOAD_MB) || 10) * 1024 * 1024,
    maxDocumentBytes: (Number(env.MAX_DOCUMENT_MB) || 30) * 1024 * 1024,
    trustProxy: env.TRUST_PROXY === 'true',
    testing: env.PAPERCLIP_TESTING === 'true',
    ollamaUrl: env.OLLAMA_URL ? env.OLLAMA_URL.replace(/\/+$/, '') : null,
    aiBaseUrls: {
      anthropic: env.ANTHROPIC_BASE_URL || null,
      openai: env.OPENAI_BASE_URL || null,
      openrouter: env.OPENROUTER_BASE_URL || null,
    },
    mcpUrl: mcpUrlOf(appUrl, env),
    publishing: env.PUBLISHING !== 'off',
    quotaBytes: env.QUOTA_MB === '0' ? null : (Number(env.QUOTA_MB) || 1000) * 1024 * 1024,
    writeBytesPerHour: env.WRITE_MB_PER_HOUR === '0' ? null : (Number(env.WRITE_MB_PER_HOUR) > 0 ? Number(env.WRITE_MB_PER_HOUR) : 20) * 1024 * 1024,
    maxUsers: Number(env.MAX_USERS) > 0 ? Math.floor(Number(env.MAX_USERS)) : null,
    adminEmails: list(env.ADMIN_EMAILS),
    terms: termsOf(env),
    sourceUrl: env.SOURCE_URL || SOURCE_URL,
    logJson: env.LOG_FORMAT === 'json',
    backupDir: path.resolve(dataDir, env.BACKUP_DIR || 'backups'),
    backupKeep: Number(env.BACKUP_KEEP) > 0 ? Math.floor(Number(env.BACKUP_KEEP)) : 7,
    purgeAfterDays: env.PURGE_AFTER_DAYS && Number(env.PURGE_AFTER_DAYS) >= 0 ? Number(env.PURGE_AFTER_DAYS) : 30,
    readerAssets: env.READER_ASSETS === 'dev' ? 'dev' : 'built',
  };
}
