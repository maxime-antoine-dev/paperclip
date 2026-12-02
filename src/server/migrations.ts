// Database migrations: Better Auth's tables first (users, sessions, accounts, verification
// tokens), then paperclip's, numbered and applied once each. Run with `npm run db:migrate`;
// the server itself never migrates. A re-run changes nothing.

import { getMigrations } from 'better-auth/db/migration';
import type { BetterAuthOptions } from 'better-auth';
import type { DB } from './db.ts';

const MIGRATIONS: { id: string; sql: string }[] = [
  {
    id: '001_projects_sharing_ops',
    sql: `
      create table project (
        id text primary key,
        title text not null,
        owner_id text not null references "user"(id) on delete cascade,
        state text not null,
        version integer not null default 0,
        summary text not null default '{}',
        created_at text not null,
        updated_at text not null,
        deleted_at text
      );
      create index project_owner on project(owner_id);

      create table share_link (
        id text primary key,
        project_id text not null references project(id) on delete cascade,
        token text not null unique,
        role text not null check (role in ('editor', 'viewer')),
        created_by text not null references "user"(id) on delete cascade,
        created_at text not null,
        revoked_at text
      );
      create index share_link_project on share_link(project_id);

      create table project_member (
        project_id text not null references project(id) on delete cascade,
        user_id text not null references "user"(id) on delete cascade,
        role text not null check (role in ('owner', 'editor', 'viewer')),
        via_link_id text references share_link(id) on delete cascade,
        created_at text not null,
        primary key (project_id, user_id)
      );
      create index project_member_user on project_member(user_id);

      create table project_invite (
        id text primary key,
        project_id text not null references project(id) on delete cascade,
        email text not null,
        role text not null check (role in ('editor', 'viewer')),
        token_hash text not null unique,
        invited_by text not null references "user"(id) on delete cascade,
        created_at text not null,
        expires_at text not null,
        accepted_at text,
        accepted_by text references "user"(id) on delete set null,
        revoked_at text
      );
      create index project_invite_project on project_invite(project_id);
      create index project_invite_email on project_invite(email);

      create table op_log (
        project_id text not null references project(id) on delete cascade,
        version integer not null,
        op_id text not null,
        op text not null,
        actor text not null,
        user_id text references "user"(id) on delete set null,
        at text not null,
        primary key (project_id, version)
      );
      create unique index op_log_op_id on op_log(project_id, op_id);

      create table upload (
        id text primary key,
        project_id text not null references project(id) on delete cascade,
        user_id text references "user"(id) on delete set null,
        name text not null,
        mime text not null,
        size integer not null,
        created_at text not null
      );
      create index upload_project on upload(project_id);
    `,
  },
];

export type MigrationReport = { auth: string[]; app: string[] };

export async function migrate(db: DB, authOptions: BetterAuthOptions): Promise<MigrationReport> {
  const plan = await getMigrations(authOptions);
  const auth = [
    ...plan.toBeCreated.map((t) => `create ${t.table}`),
    ...plan.toBeAdded.map((t) => `add ${Object.keys(t.fields).join(', ')} to ${t.table}`),
    ...plan.toBeAddedIndexes.map((i) => `index ${i.name}`),
  ];
  if (auth.length) await plan.runMigrations();

  db.exec('create table if not exists _migration (id text primary key, applied_at text not null)');
  const done = new Set(db.prepare('select id from _migration').pluck().all() as string[]);
  const app: string[] = [];
  for (const m of MIGRATIONS) {
    if (done.has(m.id)) continue;
    db.transaction(() => {
      db.exec(m.sql);
      db.prepare('insert into _migration (id, applied_at) values (?, ?)').run(m.id, new Date().toISOString());
    })();
    app.push(m.id);
  }
  return { auth, app };
}
