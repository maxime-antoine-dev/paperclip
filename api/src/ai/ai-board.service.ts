import { Injectable } from '@nestjs/common';
import { boardOutline, describeOps } from '@paperclip/core/ai';
import { INBOX, type Actor, type Board } from '@paperclip/core/model';
import { applyOp, normalizeOp, OpError, type Op } from '@paperclip/core/ops';
import { authorLine, sourceHaystack, sourceTitle, type LibrarySource, type ProjectSource } from '@paperclip/core/sources';
import { SourceLibraryService } from '../sources/source-library.service';

/** A short citation an AI can tell apart: "Kahneman 2011, “Thinking, Fast and Slow”". */
function citeOf(s: Pick<ProjectSource, 'authors' | 'year' | 'title' | 'url'>): string {
  const who = [authorLine(s.authors), s.year == null ? '' : String(s.year)].filter(Boolean).join(' ');
  return `${who ? `${who}, ` : ''}“${sourceTitle(s).slice(0, 90)}”`;
}

/** Lot 30: `after` is the board as the changes leave it, for their warnings and their undo. */
export type CheckedChanges = { ops: Op[]; lines: string[]; after: Board };

const isObj = (v: unknown): v is Record<string, unknown> => typeof v === 'object' && v !== null && !Array.isArray(v);

/**
 * AIs, small ones above all, often name a topic by its title ("The hook") where its id
 * ("hook") goes. A reference that is no topic's id but exactly one topic's title, in any
 * case, is read as that topic.
 */
function topicsByTitle(raw: unknown, board: Board): unknown {
  if (!isObj(raw)) return raw;
  const resolve = (ref: unknown) => {
    if (typeof ref !== 'string' || board.topics.some((t) => t.id === ref)) return ref;
    const named = board.topics.filter((t) => t.title.trim().toLowerCase() === ref.trim().toLowerCase());
    return named.length === 1 ? named[0].id : ref;
  };
  switch (raw.op) {
    case 'addCapsule':
      return isObj(raw.capsule) && 'topic' in raw.capsule ? { ...raw, capsule: { ...raw.capsule, topic: resolve(raw.capsule.topic) } } : raw;
    case 'moveCapsule':
      return { ...raw, topic: resolve(raw.topic) };
    case 'updateTopic':
    case 'deleteTopic':
      return { ...raw, id: resolve(raw.id) };
    case 'moveTopic':
      // Lot 36: the topic it goes in front of, too.
      return { ...raw, id: resolve(raw.id), ...('before' in raw && raw.before != null ? { before: resolve(raw.before) } : {}) };
    default:
      return raw;
  }
}

/** A capsule's picture in words: uploaded, a link, or a name from an imported board still to upload. */
function pictureOf(image: string): string | null {
  if (!image) return null;
  if (image.startsWith('file:')) return `uploaded (${image})`;
  if (/^https:\/\//.test(image)) return `from ${image}`;
  return `${image}, from an imported board, not uploaded yet`;
}

/**
 * What an AI may see of a board and of your library, and the check its proposed changes
 * go through. Shared by the chat in a project and by the MCP connector (lot 3).
 */
@Injectable()
export class AiBoardService {
  constructor(private readonly library: SourceLibraryService) {}

  /** The board as text, with the sources it cites as members see them (never their owner's notes). */
  async outline(projectId: string, board: Board): Promise<{ text: string; truncated: boolean }> {
    const cites = new Map((await this.library.projectSources(projectId)).map((s) => [s.id, citeOf(s)]));
    return boardOutline(board, cites);
  }

  /** Capsules in full, by id, for an AI that saw them cut short in the outline. */
  readCapsules(board: Board, ids: unknown): string {
    const wanted = Array.isArray(ids) ? ids.filter((x): x is string => typeof x === 'string').slice(0, 50) : [];
    if (!wanted.length) return 'Give the ids of the capsules to read, as a list.';
    const out = wanted.map((id) => {
      const c = board.capsules.find((x) => x.id === id);
      if (!c) return { id, missing: 'No capsule has this id.' };
      return {
        id: c.id, topic: c.topic, title: c.title, kind: c.type, status: c.status, detail: c.detail, source: c.source,
        link: c.link, reference: c.ref, next: c.next, check: c.check, optional: c.optional, sourceId: c.sourceId || null,
        locator: c.locator || null, text: c.text || null,
        // Lot 25: what an app put on the capsule, so it can check its work.
        picture: pictureOf(c.image), chart: c.chart ?? null,
        // Lot 31: what the person asks an AI to do with it, and whether an AI did.
        aiRequest: c.aiRequest ?? null, ask: c.ask || null,
        // Lots 34 and 36: how its figure sits, its caption, and how it follows from the one before.
        display: c.display ?? null, caption: c.caption || null, connector: c.connector || null,
      };
    });
    return JSON.stringify(out, null, 1);
  }

  /** Your sources whose fields hold every word of `query`, newest first. Your own notes count. */
  async searchLibrary(userId: string, query: unknown, limit = 15): Promise<string> {
    const words = (typeof query === 'string' ? query : '').toLowerCase().split(/\s+/).filter(Boolean);
    const all: LibrarySource[] = await this.library.list(userId);
    const hits = all.filter((s) => {
      const hay = `${sourceHaystack(s)} ${s.note}`.toLowerCase();
      return words.every((w) => hay.includes(w));
    });
    if (!hits.length) return words.length ? 'No source in the library matches.' : 'The library is empty.';
    return JSON.stringify(hits.slice(0, limit).map((s) => ({
      id: s.id, kind: s.kind, title: s.title, authors: s.authors, year: s.year, publishedIn: s.publishedIn,
      doi: s.doi || undefined, isbn: s.isbn || undefined, url: s.url || undefined, pages: s.pages || undefined,
      tags: s.tags.length ? s.tags : undefined, note: s.note || undefined,
    })), null, 1) + (hits.length > limit ? `\n(${hits.length - limit} more: search with more words)` : '');
  }

  /**
   * Checks changes proposed by an AI against the board as it is: each one must be a valid
   * change and apply after the ones before it, and a capsule may cite only a source of the
   * person's library or one the project already cites (the same rule as BoardService).
   * Answers the normalized changes (ids filled in) and their description, or the problems.
   */
  async check(board: Board, raw: unknown, ctx: { userId: string; projectId: string; actor: Actor }): Promise<CheckedChanges | { problems: string[] }> {
    if (!Array.isArray(raw) || !raw.length) return { problems: ['Give the changes as a non-empty list.'] };
    if (raw.length > 100) return { problems: ['At most 100 changes at once.'] };
    const problems: string[] = [];
    const ops: Op[] = [];
    let work = board;
    const own = new Set((await this.library.keysOf(ctx.userId)).map((k) => k.id));
    const cited = new Set((await this.library.projectSources(ctx.projectId)).map((s) => s.id));
    raw.forEach((r, i) => {
      try {
        const op = normalizeOp(topicsByTitle(r, work));
        const sid = op.op === 'addCapsule' ? op.capsule.sourceId : op.op === 'updateCapsule' ? op.patch.sourceId : undefined;
        if (typeof sid === 'string' && sid && !own.has(sid) && !cited.has(sid)) throw new OpError('That source is not in the library: search it first, and use its id.');
        if (op.op === 'addCapsule' && !op.capsule.topic) op.capsule.topic = INBOX;
        // The board would quietly put it in the inbox, while the card says another topic.
        if (op.op === 'addCapsule' && !work.topics.some((t) => t.id === op.capsule.topic)) throw new OpError('That topic does not exist.');
        work = applyOp(work, op, { at: '1970-01-01T00:00:00.000Z', by: ctx.actor });
        ops.push(op);
      } catch (e) {
        if (!(e instanceof OpError)) throw e;
        // Say what would have worked: the AI corrects itself from this.
        const hint = /topic/i.test(e.message) ? ` The topic ids are: ${work.topics.map((t) => t.id).join(', ')}.`
          : /capsule no longer exists/.test(e.message) ? ' Use a capsule id from the board (read_capsules shows them in full).' : '';
        problems.push(`Change ${i + 1}: ${e.message}${hint}`);
      }
    });
    if (problems.length) return { problems };
    return { ops, lines: describeOps(board, ops), after: work };
  }
}
