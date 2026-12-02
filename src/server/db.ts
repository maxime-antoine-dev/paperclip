import path from 'node:path';
import Database from 'better-sqlite3';

export type DB = Database.Database;

/** Opens the SQLite file. Pass ":memory:" for tests. */
export function openDb(dataDir: string, file = 'paperclip.db'): DB {
  const db = new Database(file === ':memory:' ? ':memory:' : path.join(dataDir, file));
  db.pragma('journal_mode = WAL');
  db.pragma('foreign_keys = ON');
  db.pragma('busy_timeout = 5000');
  return db;
}
