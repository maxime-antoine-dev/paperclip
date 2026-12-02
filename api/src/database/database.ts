// The two connections to the one SQLite file: TypeORM's, for paperclip's tables, and Better
// Auth's own, for accounts and sessions. Both use WAL, enforce foreign keys (deleting an
// account cascades to its projects and sources) and wait up to 5 s for a lock.

import Database from 'better-sqlite3';
import type { DataSourceOptions } from 'typeorm';
import type { Config } from '../config/config';
import { ENTITIES, MIGRATIONS } from './entities';

export const BUSY_TIMEOUT_MS = 5000;

export function dataSourceOptions(config: Config): DataSourceOptions {
  return {
    type: 'better-sqlite3',
    database: config.databaseFile,
    entities: ENTITIES,
    migrations: MIGRATIONS,
    migrationsTableName: 'typeorm_migration',
    synchronize: false,
    migrationsRun: false,
    enableWAL: true,
    timeout: BUSY_TIMEOUT_MS,
  };
}

/** Better Auth's connection. TypeORM's driver turns foreign keys on by itself; this one must be told. */
export function openAuthDatabase(config: Config): Database.Database {
  const db = new Database(config.databaseFile);
  db.pragma('journal_mode = WAL');
  db.pragma('foreign_keys = ON');
  db.pragma(`busy_timeout = ${BUSY_TIMEOUT_MS}`);
  return db;
}
