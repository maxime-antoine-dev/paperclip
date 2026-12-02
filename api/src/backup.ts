// npm run backup: copies the database, the files and the secret into BACKUP_DIR, keeping the
// last BACKUP_KEEP. Safe while the server runs. See docs/deploy.md for cron and off-site copies.

import 'reflect-metadata';
import { loadConfig } from './config/config';
import { backup } from './operations/backup';

const config = loadConfig();
const mb = (n: number) => `${(n / 1048576).toFixed(1)} MB`;
backup(config)
  .then((r) => {
    console.log(`[backup] ${r.dir}: the database and ${r.files} files (${r.linked} unchanged, linked; ${mb(r.bytes)} copied)`);
    for (const old of r.removed) console.log(`[backup] removed the older ${old}`);
  })
  .catch((err: unknown) => {
    console.error(`[backup] failed: ${err instanceof Error ? err.message : String(err)}`);
    process.exit(1);
  });
