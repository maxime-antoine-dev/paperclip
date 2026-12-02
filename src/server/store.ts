// Every database read and write paperclip makes (Better Auth manages its own tables).
// Kept in one file so moving to another database later touches one place.

import crypto from 'node:crypto';
import type { DB } from './db.ts';
import { applyOp, normalizeOp, OpError, type LoggedOp, type Op } from '@paperclip/core/ops';
import { LIMITS, sourceIdsOf, summarize, type Actor, type Board, type Role, type Summary } from '@paperclip/core/model';
import type { LibrarySource, ProjectSource, Source, SourceFields, SourceKindId, Visibility } from '@paperclip/core/sources';

export const RANK: Record<Role, number> = { viewer: 1, editor: 2, owner: 3 };
const INVITE_DAYS = 14;

const now = () => new Date().toISOString();
const token = () => crypto.randomBytes(24).toString('base64url');
const hash = (s: string) => crypto.createHash('sha256').update(s).digest('hex');
const id = (prefix: string) => `${prefix}_${crypto.randomBytes(12).toString('base64url')}`;

export type ProjectRow = {
  id: string; title: string; owner_id: string; state: string; version: number; summary: string;
  created_at: string; updated_at: string; deleted_at: string | null;
};
export type ProjectListItem = {
  id: string; title: string; role: Role; summary: Summary; createdAt: string; updatedAt: string;
  owner: { id: string; name: string; email: string };
};
export type LinkRow = { id: string; project_id: string; token: string; role: 'editor' | 'viewer'; created_by: string; created_at: string };
export type InviteRow = {
  id: string; project_id: string; email: string; role: 'editor' | 'viewer'; token_hash: string; invited_by: string;
  created_at: string; expires_at: string; accepted_at: string | null; accepted_by: string | null; revoked_at: string | null;
};
export type OpResult = { opId: string; ok: true; version?: number } | { opId: string; ok: false; error: string };
export type UserRow = { id: string; name: string; email: string; image: string | null };
export type SourceRow = {
  id: string; owner_id: string; kind: SourceKindId; kind_unsure: number; title: string; authors: string; year: number | null;
  published_in: string; publisher: string; doi: string; isbn: string; url: string; accessed: string; pages: string;
  tags: string; note: string; to_check: string; visibility: Visibility;
  file_name: string | null; file_mime: string | null; file_size: number | null; file_hash: string | null;
  created_at: string; updated_at: string;
};
export type StoredFile = { name: string; mime: string; size: number; hash: string };

export function sourceOf(r: SourceRow): Source {
  return {
    id: r.id, kind: r.kind, kindUnsure: Boolean(r.kind_unsure), title: r.title, authors: JSON.parse(r.authors), year: r.year,
    publishedIn: r.published_in, publisher: r.publisher, doi: r.doi, isbn: r.isbn, url: r.url, accessed: r.accessed,
    pages: r.pages, tags: JSON.parse(r.tags), note: r.note, check: r.to_check, visibility: r.visibility,
    file: r.file_name ? { name: r.file_name, mime: r.file_mime ?? '', size: r.file_size ?? 0 } : null,
    createdAt: r.created_at, updatedAt: r.updated_at,
  };
}

/** The library source a change points a capsule to, if any. */
function referencedSource(op: Op): string | null {
  const v = op.op === 'addCapsule' ? op.capsule.sourceId : op.op === 'updateCapsule' ? op.patch.sourceId : undefined;
  return typeof v === 'string' && v ? v : null;
}

export class StoreError extends Error {
  status: number;
  constructor(status: number, message: string) {
    super(message);
    this.status = status;
  }
}

/** Prepared on first use: the tables may not exist yet when the store is created (migrations). */
function prepare(db: DB) {
  return {
    project: db.prepare<[string], ProjectRow>('select * from project where id = ? and deleted_at is null'),
    member: db.prepare<[string, string], { role: Role; via_link_id: string | null }>(
      'select role, via_link_id from project_member where project_id = ? and user_id = ?'),
    linkByToken: db.prepare<[string], LinkRow>(
      `select l.* from share_link l join project p on p.id = l.project_id
       where l.token = ? and l.revoked_at is null and p.deleted_at is null`),
    linkOf: db.prepare<[string], LinkRow>('select * from share_link where project_id = ? and revoked_at is null'),
    user: db.prepare<[string], UserRow>('select id, name, email, image from "user" where id = ?'),
    opById: db.prepare<[string, string], { version: number }>('select version from op_log where project_id = ? and op_id = ?'),
    insertOp: db.prepare('insert into op_log (project_id, version, op_id, op, actor, user_id, at) values (?, ?, ?, ?, ?, ?, ?)'),
    saveState: db.prepare('update project set state = ?, version = ?, summary = ?, updated_at = ? where id = ?'),
    entries: db.prepare<[string, number], { version: number; op: string; actor: string; at: string }>(
      'select version, op, actor, at from op_log where project_id = ? and version > ? order by version'),
    source: db.prepare<[string], SourceRow>('select * from source where id = ?'),
    inProject: db.prepare<[string, string], { one: number }>('select 1 as one from project_source where project_id = ? and source_id = ?'),
    projectSourceIds: db.prepare<[string], string>('select source_id from project_source where project_id = ?').pluck(),
    linkSource: db.prepare('insert or ignore into project_source (project_id, source_id) select ?, id from source where id = ?'),
    unlinkSource: db.prepare('delete from project_source where project_id = ? and source_id = ?'),
  };
}

const SOURCE_COLUMNS = [
  'kind', 'kind_unsure', 'title', 'authors', 'year', 'published_in', 'publisher', 'doi', 'isbn', 'url', 'accessed', 'pages',
  'tags', 'note', 'to_check', 'visibility',
] as const;

function sourceValues(f: SourceFields) {
  return [
    f.kind, f.kindUnsure ? 1 : 0, f.title, JSON.stringify(f.authors), f.year, f.publishedIn, f.publisher, f.doi, f.isbn, f.url,
    f.accessed, f.pages, JSON.stringify(f.tags), f.note, f.check, f.visibility,
  ];
}

export function createStore(db: DB) {
  let cache: ReturnType<typeof prepare> | null = null;
  const q = () => (cache ??= prepare(db));

  function addMember(projectId: string, userId: string, role: Role, viaLinkId: string | null) {
    db.prepare(`insert into project_member (project_id, user_id, role, via_link_id, created_at) values (?, ?, ?, ?, ?)
                on conflict (project_id, user_id) do update set role = excluded.role, via_link_id = excluded.via_link_id`)
      .run(projectId, userId, role, viaLinkId, now());
  }

  /** Makes project_source list exactly the sources the board points to (ids of deleted sources are skipped). */
  function syncProjectSources(projectId: string, board: Board) {
    const want = sourceIdsOf(board);
    const have = new Set(q().projectSourceIds.all(projectId));
    for (const sid of want) if (!have.has(sid)) q().linkSource.run(projectId, sid);
    for (const sid of have) if (!want.has(sid)) q().unlinkSource.run(projectId, sid);
  }

  return {
    /** Runs `fn` in one transaction (nested calls become savepoints). */
    transaction: <T>(fn: () => T): T => db.transaction(fn)(),
    getProject: (projectId: string) => q().project.get(projectId) ?? null,
    getUser: (userId: string) => q().user.get(userId) ?? null,
    roleOf(projectId: string, userId: string): Role | null {
      return q().member.get(projectId, userId)?.role ?? null;
    },
    activeLink: (tokenValue: string) => q().linkByToken.get(tokenValue) ?? null,

    createProject(ownerId: string, title: string, board: Board): ProjectRow {
      const pid = id('p');
      const at = now();
      db.transaction(() => {
        db.prepare(`insert into project (id, title, owner_id, state, version, summary, created_at, updated_at)
                    values (?, ?, ?, ?, 0, ?, ?, ?)`)
          .run(pid, title, ownerId, JSON.stringify(board), JSON.stringify(summarize(board)), at, at);
        addMember(pid, ownerId, 'owner', null);
        syncProjectSources(pid, board);
      })();
      return q().project.get(pid)!;
    },

    listProjects(userId: string): ProjectListItem[] {
      const rows = db.prepare<[string], ProjectRow & { role: Role; owner_name: string; owner_email: string }>(
        `select p.*, m.role, u.name as owner_name, u.email as owner_email
         from project_member m join project p on p.id = m.project_id join "user" u on u.id = p.owner_id
         where m.user_id = ? and p.deleted_at is null order by p.updated_at desc`).all(userId);
      return rows.map((r) => ({
        id: r.id, title: r.title, role: r.role, summary: JSON.parse(r.summary), createdAt: r.created_at, updatedAt: r.updated_at,
        owner: { id: r.owner_id, name: r.owner_name, email: r.owner_email },
      }));
    },

    renameProject(projectId: string, title: string) {
      db.prepare('update project set title = ?, updated_at = ? where id = ?').run(title, now(), projectId);
    },
    /** Hidden at once; the row and its files stay until a purge job exists (see STATUS.md). */
    softDeleteProject(projectId: string) {
      db.prepare('update project set deleted_at = ? where id = ?').run(now(), projectId);
    },
    leaveProject(projectId: string, userId: string) {
      db.prepare(`delete from project_member where project_id = ? and user_id = ? and role != 'owner'`).run(projectId, userId);
    },

    /**
     * Applies changes in order. A change already applied (same op id) is acknowledged, not repeated.
     * A capsule may point only to a source in the actor's own library, or to one the project
     * already cites (so collaborators can reuse each other's sources inside a project).
     */
    applyOps(projectId: string, ops: { id: string; op: unknown }[], actor: Actor, userId: string | null) {
      return db.transaction(() => {
        const row = q().project.get(projectId);
        if (!row) throw new StoreError(404, 'This project no longer exists.');
        let board = JSON.parse(row.state) as Board;
        let version = row.version;
        const results: OpResult[] = [];
        for (const { id: opId, op } of ops) {
          const seen = q().opById.get(projectId, opId);
          if (seen) { results.push({ opId, ok: true, version: seen.version }); continue; }
          try {
            const norm: Op = normalizeOp(op);
            const sid = referencedSource(norm);
            if (sid) {
              const src = q().source.get(sid);
              if (!src) throw new OpError('That source is no longer in any library.');
              if (src.owner_id !== userId && !q().inProject.get(projectId, sid)) throw new OpError('That source is not in your library.');
            }
            const at = now();
            const next = applyOp(board, norm, { at, by: actor });
            if (next === board) { results.push({ opId, ok: true }); continue; }
            version += 1;
            q().insertOp.run(projectId, version, opId, JSON.stringify(norm), JSON.stringify(actor), userId, at);
            board = next;
            results.push({ opId, ok: true, version });
          } catch (e) {
            if (e instanceof OpError) results.push({ opId, ok: false, error: e.message });
            else throw e;
          }
        }
        if (version !== row.version) {
          const state = JSON.stringify(board);
          if (state.length > LIMITS.boardBytes) throw new StoreError(413, 'This board has reached its size limit.');
          q().saveState.run(state, version, JSON.stringify(summarize(board)), now(), projectId);
          syncProjectSources(projectId, board);
        }
        return { results, version };
      })();
    },

    /** The changes after `since`, in order. */
    entriesSince(projectId: string, since: number): LoggedOp[] {
      return q().entries.all(projectId, since).map((r) => ({
        version: r.version, op: JSON.parse(r.op), by: JSON.parse(r.actor), at: r.at,
      }));
    },

    // ---- Sharing ---------------------------------------------------------------------------

    sharing(projectId: string) {
      const members = db.prepare<[string], { user_id: string; role: Role; via_link_id: string | null; created_at: string; name: string; email: string; image: string | null }>(
        `select m.user_id, m.role, m.via_link_id, m.created_at, u.name, u.email, u.image
         from project_member m join "user" u on u.id = m.user_id where m.project_id = ?
         order by case m.role when 'owner' then 0 else 1 end, m.created_at`).all(projectId);
      const invites = db.prepare<[string, string], InviteRow>(
        `select * from project_invite where project_id = ? and accepted_at is null and revoked_at is null and expires_at > ?
         order by created_at`).all(projectId, now());
      const link = q().linkOf.get(projectId) ?? null;
      return {
        members: members.map((m) => ({
          userId: m.user_id, role: m.role, viaLink: Boolean(m.via_link_id), name: m.name, email: m.email, image: m.image, since: m.created_at,
        })),
        invites: invites.map((i) => ({ id: i.id, email: i.email, role: i.role, createdAt: i.created_at, expiresAt: i.expires_at })),
        link: link ? { role: link.role, token: link.token, createdAt: link.created_at } : null,
      };
    },

    /** Returns the raw token, to put in the email. Only its hash is stored. */
    createInvite(projectId: string, email: string, role: 'editor' | 'viewer', invitedBy: string) {
      const raw = token();
      const at = new Date();
      const expires = new Date(at.getTime() + INVITE_DAYS * 86400_000);
      db.transaction(() => {
        // One live invite per email and project: a new one replaces the old.
        db.prepare(`update project_invite set revoked_at = ? where project_id = ? and lower(email) = lower(?)
                    and accepted_at is null and revoked_at is null`).run(at.toISOString(), projectId, email);
        db.prepare(`insert into project_invite (id, project_id, email, role, token_hash, invited_by, created_at, expires_at)
                    values (?, ?, ?, ?, ?, ?, ?, ?)`)
          .run(id('inv'), projectId, email, role, hash(raw), invitedBy, at.toISOString(), expires.toISOString());
      })();
      return raw;
    },
    inviteById(projectId: string, inviteId: string) {
      return db.prepare<[string, string], InviteRow>('select * from project_invite where id = ? and project_id = ?').get(inviteId, projectId) ?? null;
    },
    revokeInvite(projectId: string, inviteId: string) {
      db.prepare('update project_invite set revoked_at = ? where id = ? and project_id = ? and accepted_at is null').run(now(), inviteId, projectId);
    },
    inviteByToken(raw: string) {
      return db.prepare<[string], InviteRow>('select * from project_invite where token_hash = ?').get(hash(raw)) ?? null;
    },
    hasPendingInvite(email: string): boolean {
      return Boolean(db.prepare(`select 1 from project_invite i join project p on p.id = i.project_id
        where lower(i.email) = lower(?) and i.accepted_at is null and i.revoked_at is null and i.expires_at > ? and p.deleted_at is null`)
        .get(email, now()));
    },
    acceptInvite(invite: InviteRow, userId: string) {
      db.transaction(() => {
        const current = q().member.get(invite.project_id, userId);
        // A direct invite replaces access that came from a link, and never lowers a role.
        const role = current && RANK[current.role] > RANK[invite.role] ? current.role : invite.role;
        addMember(invite.project_id, userId, role, null);
        db.prepare('update project_invite set accepted_at = ?, accepted_by = ? where id = ?').run(now(), userId, invite.id);
      })();
    },

    setMemberRole(projectId: string, userId: string, role: 'editor' | 'viewer') {
      db.prepare(`update project_member set role = ?, via_link_id = null where project_id = ? and user_id = ? and role != 'owner'`)
        .run(role, projectId, userId);
    },
    removeMember(projectId: string, userId: string) {
      db.prepare(`delete from project_member where project_id = ? and user_id = ? and role != 'owner'`).run(projectId, userId);
    },

    /**
     * Link sharing: null turns it off (people who joined through the link lose access);
     * a role turns it on or changes what the link allows (their role follows).
     */
    setLink(projectId: string, role: 'editor' | 'viewer' | null, userId: string) {
      return db.transaction(() => {
        const current = q().linkOf.get(projectId);
        if (!role) {
          if (current) db.prepare('delete from share_link where id = ?').run(current.id);
          return null;
        }
        if (current) {
          db.prepare('update share_link set role = ? where id = ?').run(role, current.id);
          db.prepare('update project_member set role = ? where via_link_id = ?').run(role, current.id);
          return { ...current, role };
        }
        const row = { id: id('lnk'), token: token(), role, at: now() };
        db.prepare('insert into share_link (id, project_id, token, role, created_by, created_at) values (?, ?, ?, ?, ?, ?)')
          .run(row.id, projectId, row.token, role, userId, row.at);
        return q().linkOf.get(projectId)!;
      })();
    },
    /** Adds the person through the link. People invited directly keep the access they had. */
    joinViaLink(link: LinkRow, userId: string): Role {
      const current = q().member.get(link.project_id, userId);
      if (current && !current.via_link_id) return current.role;
      addMember(link.project_id, userId, link.role, link.id);
      return link.role;
    },

    // ---- Files -----------------------------------------------------------------------------

    addUpload(projectId: string, userId: string, name: string, mime: string, size: number) {
      const uid = id('f');
      db.prepare('insert into upload (id, project_id, user_id, name, mime, size, created_at) values (?, ?, ?, ?, ?, ?, ?)')
        .run(uid, projectId, userId, name, mime, size, now());
      return uid;
    },
    getUpload(projectId: string, uploadId: string) {
      return db.prepare<[string, string], { id: string; name: string; mime: string; size: number }>(
        'select id, name, mime, size from upload where id = ? and project_id = ?').get(uploadId, projectId) ?? null;
    },

    // ---- Source library (lot 2) ---------------------------------------------------------------

    newSourceId: () => id('src'),
    getSourceRow: (sourceId: string) => q().source.get(sourceId) ?? null,

    /** Your library, newest first, each source with the projects you can open that cite it. */
    listSources(userId: string): LibrarySource[] {
      const rows = db.prepare<[string], SourceRow>('select * from source where owner_id = ? order by updated_at desc, id').all(userId);
      const uses = db.prepare<[string, string], { source_id: string; id: string; title: string }>(
        `select ps.source_id, p.id, p.title from project_source ps
         join source s on s.id = ps.source_id
         join project p on p.id = ps.project_id and p.deleted_at is null
         join project_member m on m.project_id = p.id and m.user_id = ?
         where s.owner_id = ? order by p.title`).all(userId, userId);
      const byId = new Map<string, { id: string; title: string }[]>();
      for (const u of uses) byId.set(u.source_id, [...(byId.get(u.source_id) ?? []), { id: u.id, title: u.title }]);
      return rows.map((r) => ({ ...sourceOf(r), projects: byId.get(r.id) ?? [] }));
    },

    /** What duplicate detection compares: identifiers only, for the whole library. */
    sourceKeysOf(userId: string) {
      return db.prepare<[string], { id: string; doi: string; isbn: string; url: string }>(
        'select id, doi, isbn, url from source where owner_id = ?').all(userId);
    },
    sourceByFileHash(userId: string, hash: string) {
      return db.prepare<[string, string], SourceRow>('select * from source where owner_id = ? and file_hash = ? limit 1').get(userId, hash) ?? null;
    },

    createSource(userId: string, f: SourceFields, file: StoredFile | null, sourceId = id('src')): Source {
      const at = now();
      db.prepare(`insert into source (id, owner_id, ${SOURCE_COLUMNS.join(', ')}, file_name, file_mime, file_size, file_hash, created_at, updated_at)
                  values (?, ?, ${SOURCE_COLUMNS.map(() => '?').join(', ')}, ?, ?, ?, ?, ?, ?)`)
        .run(sourceId, userId, ...sourceValues(f), file?.name ?? null, file?.mime ?? null, file?.size ?? null, file?.hash ?? null, at, at);
      return sourceOf(q().source.get(sourceId)!);
    },
    updateSource(sourceId: string, f: SourceFields): Source {
      db.prepare(`update source set ${SOURCE_COLUMNS.map((c) => `${c} = ?`).join(', ')}, updated_at = ? where id = ?`)
        .run(...sourceValues(f), now(), sourceId);
      return sourceOf(q().source.get(sourceId)!);
    },
    setSourceFile(sourceId: string, file: StoredFile | null): Source {
      db.prepare('update source set file_name = ?, file_mime = ?, file_size = ?, file_hash = ?, updated_at = ? where id = ?')
        .run(file?.name ?? null, file?.mime ?? null, file?.size ?? null, file?.hash ?? null, now(), sourceId);
      return sourceOf(q().source.get(sourceId)!);
    },
    /** Deletes a source. Capsules that pointed to it keep the dangling id and show it as unavailable. */
    deleteSource(sourceId: string) {
      db.prepare('delete from source where id = ?').run(sourceId);
    },

    /** Projects whose capsules point to a source (live or deleted), to tell open boards it changed. */
    projectsCiting(sourceId: string): string[] {
      return db.prepare<[string], string>('select project_id from project_source where source_id = ?').pluck().all(sourceId);
    },
    citedBy: (projectId: string, sourceId: string) => Boolean(q().inProject.get(projectId, sourceId)),

    /** The sources a project cites, as its members see them: no notes, no visibility. */
    projectSources(projectId: string): ProjectSource[] {
      const rows = db.prepare<[string], SourceRow & { owner_name: string; owner_email: string }>(
        `select s.*, u.name as owner_name, u.email as owner_email from project_source ps
         join source s on s.id = ps.source_id join "user" u on u.id = s.owner_id
         where ps.project_id = ? order by s.title`).all(projectId);
      return rows.map((r) => {
        const { note: _n, check: _c, visibility: _v, ...rest } = sourceOf(r);
        return { ...rest, owner: { id: r.owner_id, name: r.owner_name || r.owner_email.split('@')[0] } };
      });
    },

    // ---- Account ---------------------------------------------------------------------------

    ownedProjectIds(userId: string): string[] {
      return db.prepare<[string], { id: string }>('select id from project where owner_id = ?').all(userId).map((r) => r.id);
    },
    exportAccount(userId: string) {
      const user = q().user.get(userId);
      const owned = db.prepare<[string], ProjectRow>('select * from project where owner_id = ? and deleted_at is null').all(userId);
      const shared = db.prepare<[string], { id: string; title: string; role: Role }>(
        `select p.id, p.title, m.role from project_member m join project p on p.id = m.project_id
         where m.user_id = ? and m.role != 'owner' and p.deleted_at is null`).all(userId);
      const sources = db.prepare<[string], SourceRow>('select * from source where owner_id = ? order by created_at').all(userId);
      return {
        exportedAt: now(),
        user,
        projects: owned.map((p) => ({ id: p.id, title: p.title, createdAt: p.created_at, updatedAt: p.updated_at, board: JSON.parse(p.state) })),
        sharedWithMe: shared,
        sources: sources.map(sourceOf),
      };
    },
  };
}

export type Store = ReturnType<typeof createStore>;
