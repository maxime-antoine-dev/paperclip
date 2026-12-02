// Brings the database up to date: Better Auth's tables first (users, sessions, accounts,
// verification tokens), then paperclip's TypeORM migrations. Run with `npm run db:migrate`;
// the API never migrates on boot. A second run changes nothing.

import { getMigrations } from 'better-auth/db/migration';
import { DataSource } from 'typeorm';
import { authOptions } from '../auth/auth';
import type { Config } from '../config/config';
import { dataSourceOptions, openAuthDatabase } from './database';
import { MIGRATIONS } from './entities';

export type MigrationReport = { auth: string[]; app: string[] };

export async function migrateDatabase(config: Config): Promise<MigrationReport> {
  const authDb = openAuthDatabase(config);
  let auth: string[];
  try {
    // Only the schema matters here: no mail is sent and no hook runs while migrating. The
    // tables of the MCP connector's OAuth are made even while it is off (no HTTPS address),
    // so turning it on later needs no migration.
    const schemaConfig = { ...config, mcpUrl: config.mcpUrl ?? 'https://localhost/api/mcp' };
    const options = authOptions(schemaConfig, authDb, { send: () => Promise.resolve() }, {
      hasPendingInvite: () => Promise.resolve(false),
      beforeUserDelete: () => Promise.resolve(),
    });
    const plan = await getMigrations(options);
    auth = [
      ...plan.toBeCreated.map((t) => `create ${t.table}`),
      ...plan.toBeAdded.map((t) => `add ${Object.keys(t.fields).join(', ')} to ${t.table}`),
      ...plan.toBeAddedIndexes.map((i) => `index ${i.name}`),
    ];
    if (auth.length) await plan.runMigrations();
  } finally {
    authDb.close();
  }

  const dataSource = new DataSource(dataSourceOptions(config));
  await dataSource.initialize();
  try {
    const ran = await dataSource.runMigrations({ transaction: 'each' });
    return { auth, app: ran.map((m) => m.name) };
  } finally {
    await dataSource.destroy();
  }
}

/** The migrations the database still lacks, read without changing anything. */
export async function pendingMigrations(dataSource: DataSource): Promise<string[]> {
  const table = await dataSource.query<unknown[]>(`select 1 from sqlite_master where type = 'table' and name = 'typeorm_migration'`);
  const done = new Set(
    table.length ? (await dataSource.query<{ name: string }[]>('select name from typeorm_migration')).map((r) => r.name) : [],
  );
  return MIGRATIONS.map((M) => new M().name ?? M.name).filter((name) => !done.has(name));
}
