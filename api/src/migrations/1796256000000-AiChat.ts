import type { MigrationInterface, QueryRunner } from 'typeorm';

/** Lot 3: AI connections, the chat in a project, and the changes an AI proposes. */
export class AiChat1796256000000 implements MigrationInterface {
  name = 'AiChat1796256000000';

  async up(q: QueryRunner): Promise<void> {
    await q.query(`
      create table ai_connection (
        id text primary key,
        user_id text not null references "user"(id) on delete cascade,
        provider text not null check (provider in ('anthropic', 'openai', 'openrouter', 'ollama')),
        model text not null,
        key_sealed text not null default '',
        key_hint text not null default '',
        is_default integer not null default 0,
        created_at text not null,
        last_used_at text
      )`);
    await q.query('create index ai_connection_user on ai_connection(user_id)');
    await q.query('create unique index ai_connection_one_default on ai_connection(user_id) where is_default = 1');
    await q.query(`
      create table ai_message (
        id text primary key,
        project_id text not null references project(id) on delete cascade,
        user_id text not null references "user"(id) on delete cascade,
        role text not null check (role in ('user', 'assistant')),
        text text not null,
        actor text,
        stop text,
        created_at text not null
      )`);
    await q.query('create index ai_message_chat on ai_message(project_id, user_id, created_at)');
    await q.query(`
      create table ai_proposal (
        id text primary key,
        project_id text not null references project(id) on delete cascade,
        user_id text not null references "user"(id) on delete cascade,
        message_id text references ai_message(id) on delete set null,
        actor text not null,
        summary text not null,
        ops text not null,
        lines text not null,
        status text not null check (status in ('pending', 'accepted', 'rejected')),
        problems text,
        created_at text not null,
        decided_at text
      )`);
    await q.query('create index ai_proposal_chat on ai_proposal(project_id, user_id, created_at)');
  }

  async down(q: QueryRunner): Promise<void> {
    await q.query('drop table ai_proposal');
    await q.query('drop table ai_message');
    await q.query('drop table ai_connection');
  }
}
