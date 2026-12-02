import { type IQueryHandler, QueryHandler } from '@nestjs/cqrs';
import { DataSource } from 'typeorm';
import { parseMarkdown, plainText } from '@paperclip/core/markdown';
import { byOrder, type Board } from '@paperclip/core/model';
import { capsuleMatches, isEmptyQuery, parseQuery } from '@paperclip/core/search';
import type { SearchHit, SearchResult } from '../../search.types';
import { SearchCapsulesQuery } from './search-capsules.query';

/** Hits answered; `more` says there were others. */
const HITS = 100;
/** Characters of a hit's snippet. */
const SNIPPET = 160;
/** Source ids per lookup, under SQLite's limit on parameters. */
const CHUNK = 500;

/** A few words of a capsule's text or detail, as plain text, cut between characters. */
function snippet(text: string): string {
  const chars = [...plainText(parseMarkdown(text)).replace(/\s+/g, ' ').trim()];
  return chars.length > SNIPPET ? `${chars.slice(0, SNIPPET - 1).join('').trimEnd()}…` : chars.join('');
}

@QueryHandler(SearchCapsulesQuery)
export class SearchCapsulesHandler implements IQueryHandler<SearchCapsulesQuery, SearchResult> {
  constructor(private readonly dataSource: DataSource) {}

  async execute({ userId, q }: SearchCapsulesQuery): Promise<SearchResult> {
    const query = parseQuery(typeof q === 'string' ? q.slice(0, 200) : '');
    if (isEmptyQuery(query)) return { hits: [], more: false };
    // The boards are read whole: a person's projects are few, and each is at most 5 MB.
    const projects = await this.dataSource.query<{ id: string; title: string; state: string }[]>(
      `select p.id, p.title, p.state from project p join project_member m on m.project_id = p.id and m.user_id = ?
       where p.deleted_at is null order by p.updated_at desc, p.id`,
      [userId],
    );
    const boards = projects.map((p) => ({ ...p, board: JSON.parse(p.state) as Board }));
    // A capsule is found by the title and authors of the source it cites, as on its board.
    const cited = await this.citedSources(query.words.length ? boards.map((p) => p.board) : []);
    const hits: SearchHit[] = [];
    let more = false;
    for (const { id, title, board } of boards) {
      const topics = new Map(board.topics.map((t) => [t.id, t.title]));
      // In the board's order: topic by topic, then down each topic.
      const at = new Map(board.topics.map((t, i) => [t.id, i]));
      const found = board.capsules.filter((c) => capsuleMatches(c, query, (c.sourceId && cited.get(c.sourceId)) || []))
        .sort((a, b) => (at.get(a.topic) ?? 0) - (at.get(b.topic) ?? 0) || byOrder(a, b));
      for (const c of found) {
        if (hits.length === HITS) { more = true; break; }
        hits.push({
          project: { id, title },
          capsule: { id: c.id, title: c.title, type: c.type, status: c.status, tags: c.tags ?? [], date: c.date ?? null, topic: topics.get(c.topic) ?? '' },
          snippet: snippet(c.text || c.detail || ''),
        });
      }
      if (more) break;
    }
    return { hits, more };
  }

  /** The words each cited source is found by: its title and its authors. */
  private async citedSources(boards: Board[]): Promise<Map<string, string[]>> {
    const ids = [...new Set(boards.flatMap((b) => b.capsules.map((c) => c.sourceId).filter((x): x is string => Boolean(x))))];
    const out = new Map<string, string[]>();
    for (let i = 0; i < ids.length; i += CHUNK) {
      const part = ids.slice(i, i + CHUNK);
      const rows = await this.dataSource.query<{ id: string; title: string; authors: string }[]>(
        `select id, title, authors from source where id in (${part.map(() => '?').join(',')})`,
        part,
      );
      for (const r of rows) {
        let authors: unknown = [];
        try { authors = JSON.parse(r.authors); } catch { /* an old row: no authors */ }
        out.set(r.id, [r.title, ...(Array.isArray(authors) ? authors.filter((a): a is string => typeof a === 'string') : [])]);
      }
    }
    return out;
  }
}
