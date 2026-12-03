import type { MigrationInterface, QueryRunner } from 'typeorm';

/**
 * Lot 30: what each call of an AI app changed on a board, kept so the person can undo it
 * from the activity. Goes with its project and with the person the app acted as.
 */
export class AppRuns1796688000000 implements MigrationInterface {
  name = 'AppRuns1796688000000';

  async up(q: QueryRunner): Promise<void> {
    await q.query(`
      create table app_run (
        id text primary key,
        project_id text not null references project(id) on delete cascade,
        user_id text not null references "user"(id) on delete cascade,
        app_id text not null,
        app_name text not null,
        lines text not null,
        shot text not null,
        created_at text not null,
        undone_at text,
        undone_by text references "user"(id) on delete set null
      )`);
    await q.query('create index app_run_project on app_run(project_id, created_at)');
    await q.query('create index app_run_created on app_run(created_at)');
  }

  async down(q: QueryRunner): Promise<void> {
    await q.query('drop table app_run');
  }
}
