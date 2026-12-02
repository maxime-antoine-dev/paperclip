// Guardrail: every entity matches the table the migrations build, column for column. An
// entity changed without a migration (or the other way round) fails here, not in
// production. Better Auth's user table is its own and is only read.

import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import 'reflect-metadata';
import { DataSource } from 'typeorm';
import { afterAll, beforeAll, describe, expect, it } from 'vitest';
import { loadConfig } from '../config/config';
import { dataSourceOptions } from './database';
import { migrateDatabase } from './migrate-database';

describe('guardrail: entities match the migrated schema', () => {
  const dataDir = fs.mkdtempSync(path.join(os.tmpdir(), 'paperclip-schema-'));
  const config = loadConfig({ DATA_DIR: dataDir, AUTH_SECRET: 'schema-schema-schema-schema-schema', PAPERCLIP_TESTING: 'true' });
  const dataSource = new DataSource(dataSourceOptions(config));

  beforeAll(async () => {
    await migrateDatabase(config);
    await dataSource.initialize();
  });

  afterAll(async () => {
    await dataSource.destroy();
    fs.rmSync(dataDir, { recursive: true, force: true });
  });

  it('has a table with exactly the columns of each entity', async () => {
    const mismatches: string[] = [];
    for (const meta of dataSource.entityMetadatas) {
      const table = await dataSource.query<{ name: string; notnull: number; pk: number }[]>(`pragma table_info("${meta.tableName}")`);
      const actual = new Map(table.map((c) => [c.name, c]));
      const expected = new Set(meta.columns.map((c) => c.databaseName));
      if (!table.length) mismatches.push(`${meta.tableName}: no such table`);
      for (const col of meta.columns) {
        const found = actual.get(col.databaseName);
        if (!found) mismatches.push(`${meta.tableName}.${col.databaseName}: in the entity, not in the table`);
        else if (Boolean(found.pk) !== col.isPrimary) mismatches.push(`${meta.tableName}.${col.databaseName}: primary key differs`);
        else if (!col.isPrimary && Boolean(found.notnull) === col.isNullable) mismatches.push(`${meta.tableName}.${col.databaseName}: nullability differs`);
      }
      // Better Auth's table has more columns than paperclip reads.
      if (meta.tableName !== 'user') {
        for (const name of actual.keys()) if (!expected.has(name)) mismatches.push(`${meta.tableName}.${name}: in the table, not in the entity`);
      }
    }
    expect(mismatches).toEqual([]);
  });
});
