import { serve } from '@hono/node-server';
import { createContext } from './context.ts';

const { app, config, mailer, db } = createContext();

const pending = db.prepare(`select count(*) from sqlite_master where type = 'table' and name = '_migration'`).pluck().get();
if (!pending) {
  console.error('[paperclip] The database is not set up. Run `npm run db:migrate` first.');
  process.exit(1);
}

const server = serve({ fetch: app.fetch, port: config.port, hostname: config.host }, (info) => {
  console.log(`[paperclip] API on http://${config.host}:${info.port} · app URL ${config.appUrl} · data in ${config.dataDir}`);
  if (mailer.delivery === 'console') console.log('[paperclip] No SMTP_URL: emails (sign-in links, invitations) are printed here.');
});

for (const sig of ['SIGINT', 'SIGTERM'] as const) {
  process.on(sig, () => {
    server.close();
    db.close();
    process.exit(0);
  });
}
