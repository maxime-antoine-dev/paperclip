import type { MigrationInterface, QueryRunner } from 'typeorm';

/**
 * Lot 7, the public server: reports of published pages and their removal by the operator,
 * suspended accounts, accepted terms, and the size of a publication's files (for the
 * storage quota; 0 on pieces published before lot 7, until they are published again).
 */
export class PublicServer1796601600000 implements MigrationInterface {
  name = 'PublicServer1796601600000';

  async up(q: QueryRunner): Promise<void> {
    await q.query('alter table publication add column removed_at text');
    await q.query('alter table publication add column files_size integer not null default 0');
    await q.query(`
      create table abuse_report (
        id text primary key,
        publication_id text not null references publication(id) on delete cascade,
        reason text not null,
        details text not null default '',
        email text,
        reporter_id text references "user"(id) on delete set null,
        created_at text not null,
        resolved_at text,
        resolution text,
        resolved_by text references "user"(id) on delete set null
      )`);
    await q.query('create index abuse_report_open on abuse_report(resolved_at, created_at)');
    await q.query('create index abuse_report_publication on abuse_report(publication_id)');
    await q.query(`
      create table account_suspension (
        user_id text primary key references "user"(id) on delete cascade,
        reason text not null default '',
        created_at text not null,
        created_by text references "user"(id) on delete set null
      )`);
    await q.query(`
      create table terms_acceptance (
        user_id text not null references "user"(id) on delete cascade,
        version text not null,
        accepted_at text not null,
        primary key (user_id, version)
      )`);
  }

  async down(q: QueryRunner): Promise<void> {
    await q.query('drop table terms_acceptance');
    await q.query('drop table account_suspension');
    await q.query('drop table abuse_report');
    await q.query('alter table publication drop column files_size');
    await q.query('alter table publication drop column removed_at');
  }
}
