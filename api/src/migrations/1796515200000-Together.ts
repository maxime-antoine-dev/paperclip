import type { MigrationInterface, QueryRunner } from 'typeorm';

/**
 * Lot 5, working together: friends and their requests, comments on capsules, and which
 * friend a copied source came from. A request is to an address, or to a person you share a
 * project with (then the address stays unknown to you).
 */
export class Together1796515200000 implements MigrationInterface {
  name = 'Together1796515200000';

  async up(q: QueryRunner): Promise<void> {
    await q.query(`
      create table friend_request (
        id text primary key,
        from_id text not null references "user"(id) on delete cascade,
        to_email text,
        to_user_id text references "user"(id) on delete cascade,
        created_at text not null
      )`);
    await q.query('create unique index friend_request_email on friend_request(from_id, to_email)');
    await q.query('create unique index friend_request_user on friend_request(from_id, to_user_id)');
    await q.query('create index friend_request_to_email on friend_request(to_email)');
    await q.query('create index friend_request_to_user on friend_request(to_user_id)');
    await q.query(`
      create table friendship (
        user_a text not null references "user"(id) on delete cascade,
        user_b text not null references "user"(id) on delete cascade,
        created_at text not null,
        primary key (user_a, user_b)
      )`);
    await q.query('create index friendship_b on friendship(user_b)');
    await q.query(`
      create table comment (
        id text primary key,
        project_id text not null references project(id) on delete cascade,
        capsule_id text not null,
        author_id text not null references "user"(id) on delete cascade,
        body text not null,
        created_at text not null,
        edited_at text,
        resolved_at text,
        resolved_by text references "user"(id) on delete set null
      )`);
    await q.query('create index comment_project on comment(project_id, created_at)');
    await q.query('alter table source add column copied_from text');
  }

  async down(q: QueryRunner): Promise<void> {
    await q.query('alter table source drop column copied_from');
    await q.query('drop table comment');
    await q.query('drop table friendship');
    await q.query('drop table friend_request');
  }
}
