import { type IQueryHandler, QueryHandler } from '@nestjs/cqrs';
import { DataSource } from 'typeorm';
import type { Actor, Board } from '@paperclip/core/model';
import { ProjectAccessService } from '../../../projects/project-access.service';
import type { ActivityItem } from '../../activity.types';
import { GetActivityQuery } from './get-activity.query';

/** The board changes read back, newest first: enough for weeks of a busy project. */
const OPS = 3000;
/** One person's changes closer than this are one line. */
const GAP_MS = 15 * 60 * 1000;
/** Lines answered. */
const ITEMS = 150;

type OpRow = { op: string; op_id: string; actor: string; at: string };
type Group = { who: Actor; first: string; last: string; added: Set<string>; edited: Set<string>; removed: Set<string>; moved: Set<string>; other: number; order: string[]; runs: Set<string> };

const plural = (n: number, one: string, many = `${one}s`) => `${n} ${n === 1 ? one : many}`;

/**
 * Computed from the rows that exist already, so it needs no table of its own: the board's
 * change log (who, when, which capsule), comments, members (when they joined) and the
 * publication. Members who left and roles changed leave no row, so they are not in it.
 */
@QueryHandler(GetActivityQuery)
export class GetActivityHandler implements IQueryHandler<GetActivityQuery, { items: ActivityItem[] }> {
  constructor(
    private readonly access: ProjectAccessService,
    private readonly dataSource: DataSource,
  ) {}

  async execute({ projectId, viewer }: GetActivityQuery): Promise<{ items: ActivityItem[] }> {
    const { project } = await this.access.check(projectId, viewer, 'viewer');
    const board = JSON.parse(project.state) as Board;
    const titles = new Map<string, string>([...board.capsules, ...board.trash].map((c) => [c.id, c.title]));
    const titleOf = (id: string) => titles.get(id) || 'Untitled';

    const ops = await this.dataSource.query<OpRow[]>(
      'select op, op_id, actor, at from op_log where project_id = ? order by version desc limit ?',
      [project.id, OPS],
    );
    const groups: Group[] = [];
    for (const row of ops) {
      const op = JSON.parse(row.op) as { op: string; id?: string; capsule?: { id: string; title?: string } };
      const who = JSON.parse(row.actor) as Actor;
      let g = groups[groups.length - 1];
      // Newest first: a change joins the group if it is the same person, close enough before it.
      if (!g || g.who.id !== who.id || g.who.kind !== who.kind || Date.parse(g.first) - Date.parse(row.at) > GAP_MS) {
        g = { who, first: row.at, last: row.at, added: new Set(), edited: new Set(), removed: new Set(), moved: new Set(), other: 0, order: [], runs: new Set() };
        groups.push(g);
      }
      g.first = row.at;
      // Lot 30: an AI app's changes are logged as `mcp_<call>:<n>`, one call a run to undo.
      if (who.kind === 'ai' && row.op_id.startsWith('mcp_')) g.runs.add(row.op_id.split(':')[0]);
      const id = op.op === 'addCapsule' ? op.capsule?.id : op.id;
      if (op.op === 'addCapsule' && id) {
        if (op.capsule?.title && !titles.has(id)) titles.set(id, op.capsule.title);
        g.added.add(id);
      } else if (op.op === 'updateCapsule' && id) g.edited.add(id);
      else if ((op.op === 'deleteCapsule' || op.op === 'restoreCapsule') && id) g.removed.add(id);
      else if (op.op === 'moveCapsule' && id) g.moved.add(id);
      else g.other += 1;
      if (id && op.op.endsWith('Capsule') && !g.order.includes(id)) g.order.push(id);
    }

    // The runs still there to undo: not undone yet, and not forgotten (npm run purge).
    const asked = [...new Set(groups.flatMap((g) => [...g.runs]))];
    const open = new Set<string>();
    for (let i = 0; i < asked.length; i += 500) {
      const part = asked.slice(i, i + 500);
      const rows = await this.dataSource.query<{ id: string }[]>(
        `select id from app_run where project_id = ? and undone_at is null and id in (${part.map(() => '?').join(', ')})`, [project.id, ...part]);
      for (const r of rows) open.add(r.id);
    }

    const items: ActivityItem[] = groups.map((g) => {
      // A capsule added in the group is "added", whatever else happened to it there.
      for (const id of g.added) { g.edited.delete(id); g.moved.delete(id); }
      for (const id of g.removed) { g.edited.delete(id); g.moved.delete(id); }
      const parts = [
        g.added.size ? `added ${plural(g.added.size, 'capsule')}` : '',
        g.edited.size ? `edited ${plural(g.edited.size, 'capsule')}` : '',
        g.moved.size ? `moved ${plural(g.moved.size, 'capsule')}` : '',
        g.removed.size ? `deleted or restored ${plural(g.removed.size, 'capsule')}` : '',
        g.other ? `changed ${g.other === 1 ? 'a topic or a setting' : 'topics or settings'}` : '',
      ].filter(Boolean);
      // Newest first, so the order is reversed to name the capsules as they were touched.
      const ids = [...g.order].reverse();
      return {
        kind: 'board', at: g.last, since: g.first, who: { id: g.who.id, name: g.who.name, ai: g.who.kind === 'ai' },
        text: parts.join(', '), capsules: ids.slice(0, 3).map((id) => ({ id, title: titleOf(id) })), more: Math.max(0, ids.length - 3),
        undo: [...g.runs].filter((r) => open.has(r)),
      };
    });

    const comments = await this.dataSource.query<{ capsule_id: string; author_id: string; name: string | null; body: string; created_at: string }[]>(
      `select c.capsule_id, c.author_id, u.name, c.body, c.created_at from comment c left join "user" u on u.id = c.author_id
       where c.project_id = ? order by c.created_at desc limit ?`,
      [project.id, ITEMS],
    );
    for (const c of comments) {
      const text = c.body.replace(/\s+/g, ' ');
      items.push({
        kind: 'comment', at: c.created_at, since: c.created_at, who: { id: c.author_id, name: c.name ?? 'Someone', ai: false },
        text: `commented: “${text.length > 140 ? `${text.slice(0, 139)}…` : text}”`, capsules: [{ id: c.capsule_id, title: titleOf(c.capsule_id) }], more: 0, undo: [],
      });
    }

    // The creator's row is written with the project: they did not join it. After a transfer
    // the creator may be an editor, and the owner someone who joined; the role is the one now.
    const members = await this.dataSource.query<{ user_id: string; name: string; role: string; created_at: string }[]>(
      `select m.user_id, u.name, m.role, m.created_at from project_member m join "user" u on u.id = m.user_id
       where m.project_id = ? order by m.created_at, m.user_id`,
      [project.id],
    );
    const creator = members[0] && Date.parse(members[0].created_at) - Date.parse(project.createdAt) < 1000 ? members[0] : null;
    for (const m of members.filter((x) => x !== creator).reverse().slice(0, ITEMS)) {
      const text = m.role === 'owner' ? 'joined, and owns the project now' : `joined as ${m.role}`;
      items.push({ kind: 'joined', at: m.created_at, since: m.created_at, who: { id: m.user_id, name: m.name, ai: false }, text, capsules: [], more: 0, undo: [] });
    }

    const pub = (await this.dataSource.query<{ owner_id: string; name: string | null; audience: string; snapshot: string | null; published_at: string; updated_at: string; unpublished_at: string | null }[]>(
      `select p.owner_id, u.name, p.audience, p.snapshot, p.published_at, p.updated_at, p.unpublished_at from publication p
       left join "user" u on u.id = p.owner_id where p.project_id = ?`,
      [project.id],
    ))[0];
    if (pub) {
      const who = { id: pub.owner_id, name: pub.name ?? 'Someone', ai: false };
      const forWhom = pub.audience === 'friends' ? 'for friends' : pub.audience === 'public' ? 'publicly' : 'at a link';
      items.push({ kind: 'published', at: pub.published_at, since: pub.published_at, who, text: `published the piece ${forWhom}`, capsules: [], more: 0, undo: [] });
      if (pub.updated_at !== pub.published_at) items.push({ kind: 'published', at: pub.updated_at, since: pub.updated_at, who, text: `published the piece again ${forWhom}`, capsules: [], more: 0, undo: [] });
      if (pub.unpublished_at && pub.snapshot === null) items.push({ kind: 'published', at: pub.unpublished_at, since: pub.unpublished_at, who, text: 'unpublished the piece', capsules: [], more: 0, undo: [] });
    }

    // ISO times in UTC sort as text.
    items.sort((a, b) => (a.at < b.at ? 1 : a.at > b.at ? -1 : 0));
    return { items: items.slice(0, ITEMS) };
  }
}
