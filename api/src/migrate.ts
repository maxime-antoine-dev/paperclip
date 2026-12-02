// npm run db:migrate: brings the database up to date. Safe to run any number of times.

import 'reflect-metadata';
import { loadConfig } from './config/config';
import { migrateDatabase } from './database/migrate-database';

const config = loadConfig();
migrateDatabase(config)
  .then((report) => {
    const changes = [...report.auth, ...report.app];
    console.log(changes.length ? `[migrate] ${config.databaseFile}: ${changes.join('; ')}` : `[migrate] ${config.databaseFile}: up to date, nothing changed`);
  })
  .catch((err: unknown) => {
    console.error(err);
    process.exit(1);
  });
