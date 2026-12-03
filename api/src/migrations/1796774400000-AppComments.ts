import type { MigrationInterface, QueryRunner } from 'typeorm';

/** Lot 31: a comment an AI app wrote for its person names the app. */
export class AppComments1796774400000 implements MigrationInterface {
  name = 'AppComments1796774400000';

  async up(q: QueryRunner): Promise<void> {
    await q.query('alter table comment add column via text');
  }

  async down(q: QueryRunner): Promise<void> {
    await q.query('alter table comment drop column via');
  }
}
