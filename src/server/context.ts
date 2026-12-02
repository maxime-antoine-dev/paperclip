// Wires the server together. Used by the entry point, the migration command and the tests.

import fsp from 'node:fs/promises';
import path from 'node:path';
import fs from 'node:fs';
import { loadConfig, type Config } from './config.ts';
import { openDb } from './db.ts';
import { createMailer } from './mail.ts';
import { authOptions, createAuth } from './auth.ts';
import { createStore } from './store.ts';
import { createHub } from './hub.ts';
import { createApp } from './app.ts';

const pkg = JSON.parse(fs.readFileSync(new URL('../../package.json', import.meta.url), 'utf8')) as { version: string };

export function createContext(opts: { config?: Config; dbFile?: string; testing?: boolean } = {}) {
  const config = opts.config ?? loadConfig();
  const db = openDb(config.dataDir, opts.dbFile);
  const mailer = createMailer(config, { quiet: opts.testing });
  const store = createStore(db);
  const hub = createHub();
  const options = authOptions(config, db, mailer, {
    hasPendingInvite: (email) => store.hasPendingInvite(email),
    async beforeUserDelete(userId) {
      for (const pid of store.ownedProjectIds(userId)) {
        await fsp.rm(path.join(config.dataDir, 'uploads', pid), { recursive: true, force: true });
      }
      // The documents of the library (lot 2); the rows go with the database cascade.
      await fsp.rm(path.join(config.dataDir, 'sources', userId), { recursive: true, force: true });
    },
  }, { testing: opts.testing });
  const auth = createAuth(options);
  const app = createApp({ config, auth, store, mailer, hub, version: pkg.version });
  return { config, db, mailer, store, hub, auth, authOptions: options, app };
}
