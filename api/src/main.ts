import 'reflect-metadata';
import { Logger } from '@nestjs/common';
import { DataSource } from 'typeorm';
import { createApp } from './app.factory';
import { loadConfig } from './config/config';
import { pendingMigrations } from './database/migrate-database';
import { MailService } from './mail/mail.service';

async function bootstrap(): Promise<void> {
  const logger = new Logger('paperclip');
  const config = loadConfig();
  const app = await createApp(config);
  const pending = await pendingMigrations(app.get(DataSource));
  if (pending.length) {
    logger.error(`The database is not up to date (${pending.join(', ')}). Run \`npm run db:migrate\` first.`);
    await app.close();
    process.exit(1);
  }
  app.enableShutdownHooks();
  await app.listen(config.port, config.host);
  logger.log(`API on http://${config.host}:${config.port} · app URL ${config.appUrl} · data in ${config.dataDir}`);
  if (app.get(MailService).delivery === 'console') logger.log('No SMTP_URL: emails (sign-in links, invitations) are printed here.');
}

bootstrap().catch((err: unknown) => {
  console.error(err);
  process.exit(1);
});
