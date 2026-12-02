// npm run restore -- <backup folder> [--replace]: puts a backup back into DATA_DIR. Stop the
// server first. With --replace, the current data moves aside rather than being deleted.
// Then run `npm run db:migrate` (a backup from an older version) and start the server.

import 'reflect-metadata';
import { loadConfig } from './config/config';
import { restore } from './operations/backup';

const args = process.argv.slice(2);
const from = args.find((a) => !a.startsWith('--'));
if (!from) {
  console.error('[restore] Say which backup: npm run restore -- <folder> [--replace]');
  process.exit(1);
}
const config = loadConfig();
restore(config, from, { replace: args.includes('--replace') })
  .then(({ movedAside }) => {
    if (movedAside) console.log(`[restore] the data that was there is in ${movedAside}`);
    console.log(`[restore] ${from} is back in ${config.dataDir}. Run \`npm run db:migrate\`, then start the server.`);
  })
  .catch((err: unknown) => {
    console.error(`[restore] failed: ${err instanceof Error ? err.message : String(err)}`);
    process.exit(1);
  });
