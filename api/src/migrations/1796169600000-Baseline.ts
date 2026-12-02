import type { MigrationInterface, QueryRunner } from 'typeorm';
import { LEGACY_MIGRATIONS } from '../database/legacy-migrations';

/**
 * The schema as lots 1 and 2 built it, through their numbered migrations. On a new
 * database it creates every table. On a lot 1 or lot 2 database it applies only the
 * numbered migrations missing from `_migration`, so an existing install needs no data
 * move. Either way TypeORM then records this baseline as done.
 */
export class Baseline1796169600000 implements MigrationInterface {
  name = 'Baseline1796169600000';

  async up(queryRunner: QueryRunner): Promise<void> {
    await queryRunner.query('create table if not exists _migration (id text primary key, applied_at text not null)');
    const rows = (await queryRunner.query('select id from _migration')) as { id: string }[];
    const done = new Set(rows.map((r) => r.id));
    for (const m of LEGACY_MIGRATIONS) {
      if (done.has(m.id)) continue;
      // better-sqlite3 prepares one statement at a time. The legacy SQL has no ';' inside strings.
      for (const statement of m.sql.split(';').map((s) => s.trim()).filter(Boolean)) {
        await queryRunner.query(statement);
      }
      await queryRunner.query('insert into _migration (id, applied_at) values (?, ?)', [m.id, new Date().toISOString()]);
    }
  }

  down(): Promise<void> {
    return Promise.reject(new Error('The baseline cannot be reverted: it would drop every table.'));
  }
}
