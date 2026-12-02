import type { MigrationInterface, QueryRunner } from 'typeorm';

/** Lot 4: the writing prompts people write, private or shared with a project. */
export class WritingPrompts1796342400000 implements MigrationInterface {
  name = 'WritingPrompts1796342400000';

  async up(q: QueryRunner): Promise<void> {
    await q.query(`
      create table writing_prompt (
        id text primary key,
        owner_id text not null references "user"(id) on delete cascade,
        project_id text references project(id) on delete set null,
        name text not null,
        body text not null,
        scope text not null,
        answers text not null check (answers in ('text', 'check', 'chat')),
        created_at text not null,
        updated_at text not null
      )`);
    await q.query('create index writing_prompt_owner on writing_prompt(owner_id)');
    await q.query('create index writing_prompt_project on writing_prompt(project_id)');
  }

  async down(q: QueryRunner): Promise<void> {
    await q.query('drop table writing_prompt');
  }
}
