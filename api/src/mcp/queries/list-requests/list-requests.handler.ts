import { type IQueryHandler, QueryHandler } from '@nestjs/cqrs';
import { DataSource } from 'typeorm';
import { byOrder, KINDS, type Board } from '@paperclip/core/model';
import { ListRequestsQuery } from './list-requests.query';

/** Requests answered at once; more are left for a later call. */
const MAX = 100;
const KIND_LABEL: Record<string, string> = Object.fromEntries(KINDS.map((k) => [k.id, k.label]));

/**
 * Lot 31: the capsules marked "waiting for AI" in the live projects the person owns or
 * edits, most recently changed project first, each in its board's order, with what was
 * asked. Viewers' projects are left out: an app could not finish their requests.
 */
@QueryHandler(ListRequestsQuery)
export class ListRequestsHandler implements IQueryHandler<ListRequestsQuery, string> {
  constructor(private readonly dataSource: DataSource) {}

  async execute({ user }: ListRequestsQuery): Promise<string> {
    const projects = await this.dataSource.query<{ id: string; title: string; state: string }[]>(
      `select p.id, p.title, p.state from project p join project_member m on m.project_id = p.id and m.user_id = ? and m.role in ('owner', 'editor')
       where p.deleted_at is null order by p.updated_at desc, p.id`,
      [user.id],
    );
    const out: Record<string, unknown>[] = [];
    let more = 0;
    for (const p of projects) {
      const board = JSON.parse(p.state) as Board;
      const topics = new Map(board.topics.map((t, i) => [t.id, { title: t.title, i }]));
      const waiting = board.capsules.filter((c) => c.aiRequest === 'waiting')
        .sort((a, b) => (topics.get(a.topic)?.i ?? 0) - (topics.get(b.topic)?.i ?? 0) || byOrder(a, b));
      for (const c of waiting) {
        if (out.length === MAX) { more += 1; continue; }
        out.push({
          projectId: p.id, project: p.title, capsuleId: c.id, title: c.title, kind: KIND_LABEL[c.type] ?? c.type,
          topic: topics.get(c.topic)?.title ?? c.topic, ask: c.ask || 'Enhance it: no words were given.',
        });
      }
    }
    if (!out.length) return 'No request is waiting.';
    return JSON.stringify(out, null, 1) + (more ? `\n(${more} more: finish these first)` : '');
  }
}
