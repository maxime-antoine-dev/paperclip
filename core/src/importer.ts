// Turns a board file into a valid Board. Accepts paperclip's own export and the board.json of
// the original local board app (fields `repo`, `review`, `origin: "you" | "claude"`).
// Every field is rebuilt and checked: an imported file is untrusted input.

import { cleanChart, type Chart } from './charts.ts';
import { cleanDisplay, LayoutError, type CapsuleDisplay } from './layout.ts';
import { cleanDate, cleanTags, OpError } from './ops.ts';
import { cleanWriting, defaultWriting, WritingError, type Writing } from './writing.ts';
import {
  INBOX, LIMITS, ID_RE, KIND_IDS, SOURCE_ID_RE, STATUS_IDS, byOrder, inboxTitle, newId,
  type Actor, type Board, type Capsule, type HistoryEntry, type Topic, type TrashedCapsule, type KindId, type StatusId,
} from './model.ts';

export type ImportResult = { title: string; board: Board; warnings: string[] };

const isObj = (v: unknown): v is Record<string, any> => typeof v === 'object' && v !== null && !Array.isArray(v);
const AI_CLAUDE: Actor = { kind: 'ai', id: 'claude', name: 'Claude' };

export function importBoard(raw: unknown, importer: Actor, now: string): ImportResult {
  if (!isObj(raw)) throw new Error('This file is not a board: it should be a JSON object.');
  if (!Array.isArray(raw.capsules) || !Array.isArray(raw.topics)) {
    throw new Error('This file is not a board: it has no "topics" and "capsules" lists.');
  }
  const warnings: string[] = [];
  const warn = (w: string) => { if (warnings.length < 50) warnings.push(w); };

  const text = (field: keyof typeof LIMITS.text, v: unknown, where: string) => {
    if (typeof v !== 'string') return '';
    const s = v.replace(/\r\n/g, '\n').trim();
    const max = LIMITS.text[field];
    if (s.length > max) { warn(`${where}: ${field} cut to ${max} characters.`); return s.slice(0, max); }
    return s;
  };
  const iso = (v: unknown) => (typeof v === 'string' && !Number.isNaN(Date.parse(v)) ? new Date(v).toISOString() : now);
  const actor = (v: unknown): Actor => {
    if (v === 'claude') return AI_CLAUDE;
    if (v === 'you' || v == null) return importer;
    if (isObj(v) && (v.kind === 'user' || v.kind === 'ai') && typeof v.id === 'string' && typeof v.name === 'string') {
      return { kind: v.kind, id: v.id.slice(0, 100), name: v.name.slice(0, 100) };
    }
    return importer;
  };
  const history = (v: unknown): HistoryEntry[] => (Array.isArray(v) ? v : [])
    .filter(isObj)
    .map((e) => ({ at: iso(e.at), by: actor(e.by), note: typeof e.note === 'string' ? e.note.slice(0, 300) : '' }))
    .slice(-LIMITS.history);

  // Topics
  const topicIds = new Map<string, string>();
  const topics: Topic[] = [];
  for (const t of raw.topics.slice(0, LIMITS.topics)) {
    if (!isObj(t)) continue;
    const title = text('title', t.title, 'A topic') || 'Untitled topic';
    let id = typeof t.id === 'string' && ID_RE.test(t.id) && !topicIds.has(t.id) ? t.id : newId('t');
    if (t.id === INBOX) id = INBOX;
    if (typeof t.id === 'string') topicIds.set(t.id, id);
    if (topics.some((x) => x.id === id)) continue;
    // Lot 36: its title in the piece, a hidden heading, a new page.
    const heading = id === INBOX ? '' : text('title', t.heading, `Topic "${title}"`);
    topics.push({
      id, title, blurb: text('blurb', t.blurb, `Topic "${title}"`),
      ...(heading ? { heading } : {}), ...(id !== INBOX && t.hideHeading === true ? { hideHeading: true } : {}), ...(id !== INBOX && t.newPage === true ? { newPage: true } : {}),
    });
  }
  if (raw.topics.length > LIMITS.topics) warn(`Only the first ${LIMITS.topics} topics were kept.`);
  const inbox = topics.find((t) => t.id === INBOX);
  const ordered = [inbox ?? { id: INBOX, title: 'Unsorted', blurb: '' }, ...topics.filter((t) => t.id !== INBOX)];

  // Capsules
  const seen = new Set<string>();
  const capsule = (c: Record<string, any>): Capsule => {
    const title = text('title', c.title, 'A capsule') || 'Untitled capsule';
    const where = `Capsule "${title.slice(0, 40)}"`;
    let id = typeof c.id === 'string' && ID_RE.test(c.id) ? c.id : newId('c');
    if (seen.has(id)) id = newId('c');
    seen.add(id);
    let type = c.type as KindId;
    if (!KIND_IDS.has(type)) { warn(`${where}: unknown kind "${c.type}", set to Idea.`); type = 'idea'; }
    let status = c.status as StatusId;
    if (!STATUS_IDS.has(status)) { warn(`${where}: unknown status "${c.status}", set to Not started.`); status = 'new'; }
    const review = c.aiRequest ?? c.review ?? null;
    // Version 2 exports (lot 2) point capsules at library sources. The ids are the exporting
    // server's: the caller maps them to the importer's library with remapSources().
    const sourceId = typeof c.sourceId === 'string' && SOURCE_ID_RE.test(c.sourceId) ? c.sourceId : '';
    const locator = text('locator', c.locator, where);
    const written = text('text', c.text, where);
    // Charts (lot 8) are checked like any change; one that does not read is dropped, not the capsule.
    let chart: Chart | null = null;
    if (c.chart != null) {
      try { chart = cleanChart(c.chart); } catch (e) { warn(`${where}: its chart could not be read (${e instanceof Error ? e.message : 'unknown'}), so it was left out.`); }
    }
    // Tags and a date (lot 6): one that does not read is dropped, with a warning, not the capsule.
    const kept = <T,>(what: string, clean: () => T, none: T): T => {
      try { return clean(); } catch (e) { if (e instanceof OpError) { warn(`${where}: ${what} left out (${e.message})`); return none; } throw e; }
    };
    const tags = c.tags == null ? [] : kept('its tags were', () => cleanTags(c.tags), [] as string[]);
    const date = kept('its date was', () => cleanDate(c.date), '');
    // Lots 31, 34 and 36: the request's words, the display, the caption and the connector.
    const ask = text('ask', c.ask, where);
    const caption = text('caption', c.caption, where);
    const connector = text('connector', c.connector, where);
    let display: CapsuleDisplay | null = null;
    if (c.display != null) {
      try { display = cleanDisplay(c.display); } catch (e) { if (e instanceof LayoutError) warn(`${where}: its display was left out (${e.message})`); else throw e; }
    }
    return {
      id, title, type, status,
      topic: topicIds.get(c.topic) ?? INBOX,
      order: Number.isFinite(c.order) ? c.order : 0,
      detail: text('detail', c.detail, where),
      source: text('source', c.source, where),
      link: text('link', c.link, where),
      ref: text('ref', c.ref ?? c.repo, where),
      image: text('image', c.image, where),
      next: text('next', c.next, where),
      check: text('check', c.check, where),
      optional: Boolean(c.optional),
      aiRequest: review === 'waiting' || review === 'done' ? review : null,
      ...(sourceId ? { sourceId } : {}),
      ...(locator ? { locator } : {}),
      ...(chart ? { chart } : {}),
      ...(written ? { text: written } : {}),
      ...(tags.length ? { tags } : {}),
      ...(date ? { date } : {}),
      ...(ask ? { ask } : {}),
      ...(display ? { display } : {}),
      ...(caption ? { caption } : {}),
      ...(connector ? { connector } : {}),
      origin: actor(c.origin),
      createdAt: iso(c.createdAt),
      updatedAt: iso(c.updatedAt),
      history: history(c.history),
    };
  };

  const capsules = raw.capsules.filter(isObj).slice(0, LIMITS.capsules).map(capsule);
  if (raw.capsules.length > LIMITS.capsules) warn(`Only the first ${LIMITS.capsules} capsules were kept.`);
  const trash: TrashedCapsule[] = (Array.isArray(raw.trash) ? raw.trash : [])
    .filter(isObj).slice(-LIMITS.trash)
    .map((c: Record<string, any>) => ({ ...capsule(c), deletedAt: iso(c.deletedAt), deletedBy: actor(c.deletedBy) }));

  // Renumber each topic 0..n so the order is clean.
  for (const t of ordered) {
    capsules.filter((c) => c.topic === t.id).sort(byOrder).forEach((c, i) => { c.order = i; });
  }

  // The writing settings (lot 4): a field that does not read is left at its default.
  let writing: Writing | null = null;
  if (isObj(raw.writing)) {
    writing = defaultWriting(typeof raw.writing.preset === 'string' ? raw.writing.preset : undefined);
    for (const [k, v] of Object.entries(raw.writing)) {
      try { Object.assign(writing, cleanWriting({ [k]: v })); } catch (e) { if (e instanceof WritingError) warn(`Writing settings: ${e.message}`); else throw e; }
    }
    // A file from before lot 6 chose no language: the board stays as it was (see updateWriting).
    if (!('language' in raw.writing) || writing.language !== raw.writing.language) delete (writing as Partial<Writing>).language;
  }

  // A board that came without its inbox gets one in the piece's language (lot 6).
  if (!inbox) ordered[0].title = inboxTitle(writing?.language);
  const board: Board = { schema: 1, topics: ordered, capsules, trash, updatedAt: now, ...(writing ? { writing } : {}) };
  const size = JSON.stringify(board).length;
  if (size > LIMITS.boardBytes) throw new Error(`This board is too large (${size} bytes, at most ${LIMITS.boardBytes}).`);
  const title = typeof raw.meta?.title === 'string' ? raw.meta.title.trim().slice(0, 160)
    : typeof raw.title === 'string' ? raw.title.trim().slice(0, 160) : '';
  return { title, board, warnings };
}

/**
 * Points the capsules of an imported board at sources in the importer's library. Ids missing
 * from `map` are dropped, with one warning, since they belong to another server's library.
 */
export function remapSources(board: Board, map: ReadonlyMap<string, string>, warnings: string[]) {
  let lost = 0;
  for (const c of [...board.capsules, ...board.trash]) {
    if (!c.sourceId) continue;
    const to = map.get(c.sourceId);
    if (to) c.sourceId = to;
    else { delete c.sourceId; lost += 1; }
  }
  if (lost) warnings.push(`${lost} capsule${lost > 1 ? 's' : ''} pointed to a source missing from the file, and lost that link.`);
}
