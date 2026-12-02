import type { MigrationInterface, QueryRunner } from 'typeorm';

/**
 * Lot 9: a project's piece published at a public address. One row per project, kept when it
 * is unpublished (the snapshot goes) so that publishing again keeps the same address. The
 * audience is checked in code, not by a CHECK, so lot 5 can add "friends" without
 * rebuilding the table.
 */
export class Publications1796428800000 implements MigrationInterface {
  name = 'Publications1796428800000';

  async up(q: QueryRunner): Promise<void> {
    await q.query(`
      create table publication (
        id text primary key,
        project_id text not null unique references project(id) on delete cascade,
        owner_id text not null references "user"(id) on delete cascade,
        slug text not null,
        title text not null,
        audience text not null,
        snapshot text,
        board_version integer not null,
        version integer not null,
        published_at text not null,
        updated_at text not null,
        unpublished_at text
      )`);
  }

  async down(q: QueryRunner): Promise<void> {
    await q.query('drop table publication');
  }
}
