// Every change the board accepts. The browser applies a change at once (optimistic), the
// server applies it again and records it in the project's log, and other devices replay the
// log. applyOp is deterministic (no clock, no randomness), so all three end up identical.

import { ChartError, cleanChart } from './charts.ts';
import { cleanDisplay, LayoutError, storedLayout, type CapsuleDisplay } from './layout.ts';
import { cleanWriting, FRONT_KEYS, writingOf, WritingError, type Writing } from './writing.ts';
import {
  INBOX, LIMITS, ID_RE, KIND_IDS, SOURCE_ID_RE, STATUS_IDS, STATUSES, byOrder, newId,
  type Actor, type Board, type Capsule, type CapsuleFields, type AiRequest, type Topic, type TopicPatch,
} from './model.ts';

type TextField = keyof typeof LIMITS.text;

export type CapsuleInput = Partial<CapsuleFields> & { id?: string; topic?: string; before?: string | null };

/** A patch may set `chart` (or `display`, lot 34) to null, which removes it. */
export type CapsulePatch = Partial<Omit<CapsuleFields, 'chart' | 'display'>> & { chart?: CapsuleFields['chart'] | null; display?: CapsuleDisplay | null };

export type Op =
  | { op: 'addCapsule'; capsule: CapsuleInput & { id: string } }
  | { op: 'updateCapsule'; id: string; patch: CapsulePatch }
  | { op: 'moveCapsule'; id: string; topic: string; before: string | null }
  | { op: 'deleteCapsule'; id: string }
  | { op: 'restoreCapsule'; id: string }
  | { op: 'addTopic'; topic: { id: string; title: string; blurb?: string } }
  | { op: 'updateTopic'; id: string; patch: TopicPatch }
  /**
   * One place up or down (`dir`), or (lot 36) in front of the topic `before`, or to the end
   * when `before` is null. A change has one or the other; changes logged before lot 36 have `dir`.
   */
  | { op: 'moveTopic'; id: string; dir?: -1 | 1; before?: string | null }
  | { op: 'deleteTopic'; id: string }
  | { op: 'updateWriting'; patch: Partial<Writing> };

export type OpName = Op['op'];

/** A change with when and by whom. The server's log stores exactly this. */
export type LoggedOp = { version: number; op: Op; at: string; by: Actor };

/** An error the person can act on; anything else is a bug. */
export class OpError extends Error {
  readonly userFacing = true;
}

function fail(message: string): never {
  throw new OpError(message);
}

const OP_NAMES: ReadonlySet<string> = new Set([
  'addCapsule', 'updateCapsule', 'moveCapsule', 'deleteCapsule', 'restoreCapsule',
  'addTopic', 'updateTopic', 'moveTopic', 'deleteTopic', 'updateWriting',
]);

const FIELD_LABEL: Record<string, string> = {
  title: 'title', detail: 'detail', source: 'source', link: 'link', ref: 'reference', next: 'next step',
  check: 'what to check', image: 'image', type: 'kind', optional: 'optional flag',
  sourceId: 'library source', locator: 'locator', chart: 'chart', text: 'text', tags: 'tags', date: 'date',
  ask: 'request to the AI', display: 'display', caption: 'caption', connector: 'connector',
};

const DATE_RE = /^(\d{4})(?:-(0[1-9]|1[0-2])(?:-(0[1-9]|[12]\d|3[01]))?)?$/;
const DAYS = [31, 29, 31, 30, 31, 30, 31, 31, 30, 31, 30, 31];

/** Tags as stored: one line each, without a leading #, at most 40 characters, no duplicates. */
export function cleanTags(value: unknown): string[] {
  const raw = typeof value === 'string' ? value.split(/[,;]/) : Array.isArray(value) ? value : fail('Tags must be a list.');
  const out: string[] = [];
  const seen = new Set<string>();
  for (const t of raw) {
    if (typeof t !== 'string') fail('A tag must be text.');
    const tag = t.replace(/\s+/g, ' ').trim().replace(/^#+\s*/, '');
    if (!tag) continue;
    if (tag.length > LIMITS.tag) fail(`A tag is at most ${LIMITS.tag} characters (“${tag.slice(0, 20)}…”).`);
    const key = tag.toLowerCase();
    if (seen.has(key)) continue;
    seen.add(key);
    out.push(tag);
  }
  if (out.length > LIMITS.tags) fail(`A capsule has at most ${LIMITS.tags} tags.`);
  return out;
}

/** A year, a month or a day, as written (2019, 2019-05, 2019-05-14), or '' for none. */
export function cleanDate(value: unknown): string {
  if (value == null || value === '') return '';
  if (typeof value !== 'string') fail('A date must be text.');
  const m = DATE_RE.exec(value.trim());
  if (!m) fail('A date is a year, a month or a day: 2019, 2019-05 or 2019-05-14.');
  const [, y, mo, d] = m;
  if (d) {
    const year = Number(y);
    const leap = (year % 4 === 0 && year % 100 !== 0) || year % 400 === 0;
    const max = mo === '02' && !leap ? 28 : DAYS[Number(mo) - 1];
    if (Number(d) > max) fail(`There is no ${value.trim()}.`);
  }
  return value.trim();
}

/** Edits of the text by one person this close together make one history line. */
const TEXT_EDIT_MERGE_MS = 10 * 60 * 1000;
const STATUS_LABEL: Record<string, string> = Object.fromEntries(STATUSES.map((s) => [s.id, s.label]));

/** No value, an empty text and no tags are the same: a capsule without the field. */
const blank = (v: unknown) => (v == null || (Array.isArray(v) && v.length === 0) ? '' : v);
const isObj = (v: unknown): v is Record<string, unknown> => typeof v === 'object' && v !== null && !Array.isArray(v);
const str = (v: unknown): string | undefined => (typeof v === 'string' ? v : undefined);

export function cleanText(field: TextField, value: unknown): string {
  if (value == null) return '';
  if (typeof value !== 'string') fail(`The ${FIELD_LABEL[field] ?? field} must be text.`);
  const v = value.replace(/\r\n/g, '\n').trim();
  const max = LIMITS.text[field];
  if (v.length > max) fail(`The ${FIELD_LABEL[field] ?? field} is too long (${v.length} characters, at most ${max}).`);
  return v;
}

/** Validates the capsule fields present in `input`; returns only those. */
export function cleanFields(input: Record<string, unknown>): CapsulePatch {
  const out: CapsulePatch = {};
  for (const f of ['title', 'detail', 'source', 'link', 'ref', 'image', 'next', 'check', 'locator', 'text', 'ask', 'caption', 'connector'] as const) {
    if (f in input) out[f] = cleanText(f, input[f]);
  }
  if ('sourceId' in input) {
    const v = input.sourceId;
    if (v == null || v === '') out.sourceId = '';
    else if (typeof v !== 'string' || !SOURCE_ID_RE.test(v)) fail('That source id is not valid.');
    else out.sourceId = v;
  }
  if ('title' in out && !out.title) fail('A capsule needs a title.');
  if ('type' in input) {
    if (typeof input.type !== 'string' || !KIND_IDS.has(input.type)) fail(`Unknown kind "${String(input.type)}".`);
    out.type = input.type as CapsuleFields['type'];
  }
  if ('status' in input) {
    if (typeof input.status !== 'string' || !STATUS_IDS.has(input.status)) fail(`Unknown status "${String(input.status)}".`);
    out.status = input.status as CapsuleFields['status'];
  }
  if ('optional' in input) out.optional = Boolean(input.optional);
  if ('tags' in input) out.tags = input.tags == null ? [] : cleanTags(input.tags);
  if ('date' in input) out.date = cleanDate(input.date);
  if ('aiRequest' in input) {
    if (![null, 'waiting', 'done'].includes(input.aiRequest as AiRequest)) fail('Unknown AI request state.');
    out.aiRequest = input.aiRequest as AiRequest;
  }
  if ('display' in input) {
    try {
      out.display = cleanDisplay(input.display ?? null);
    } catch (e) {
      if (e instanceof LayoutError) fail(e.message);
      throw e;
    }
  }
  if ('chart' in input) {
    if (input.chart == null) out.chart = null;
    else {
      try {
        out.chart = cleanChart(input.chart);
      } catch (e) {
        if (e instanceof ChartError) fail(`The chart: ${e.message}`);
        throw e;
      }
    }
  }
  return out;
}

/**
 * Checks the shape of a change sent by a client and fills in missing ids, so the change that is
 * logged (and replayed by other devices) is complete. Throws OpError on anything malformed.
 */
export function normalizeOp(raw: unknown): Op {
  if (!isObj(raw) || typeof raw.op !== 'string' || !OP_NAMES.has(raw.op)) fail('Unknown change.');
  const id = (v: unknown, what: string) => {
    if (typeof v !== 'string' || !ID_RE.test(v)) fail(`That ${what} id is not valid.`);
    return v;
  };
  switch (raw.op) {
    case 'addCapsule': {
      if (!isObj(raw.capsule)) fail('A new capsule needs its fields.');
      const c = raw.capsule;
      return {
        op: 'addCapsule',
        capsule: {
          ...c,
          id: c.id == null ? newId('c') : id(c.id, 'capsule'),
          topic: str(c.topic),
          before: c.before == null ? null : id(c.before, 'capsule'),
        } as CapsuleInput & { id: string },
      };
    }
    case 'updateCapsule':
      if (!isObj(raw.patch)) fail('Nothing to change.');
      return { op: 'updateCapsule', id: id(raw.id, 'capsule'), patch: raw.patch as Partial<CapsuleFields> };
    case 'moveCapsule':
      return {
        op: 'moveCapsule', id: id(raw.id, 'capsule'), topic: id(raw.topic, 'topic'),
        before: raw.before == null ? null : id(raw.before, 'capsule'),
      };
    case 'deleteCapsule':
    case 'restoreCapsule':
      return { op: raw.op, id: id(raw.id, 'capsule') };
    case 'addTopic': {
      if (!isObj(raw.topic)) fail('A new topic needs a name.');
      const t = raw.topic;
      return {
        op: 'addTopic',
        topic: { id: t.id == null ? newId('t') : id(t.id, 'topic'), title: str(t.title) ?? '', blurb: str(t.blurb) ?? '' },
      };
    }
    case 'updateTopic':
      if (!isObj(raw.patch)) fail('Nothing to change.');
      return { op: 'updateTopic', id: id(raw.id, 'topic'), patch: raw.patch as TopicPatch };
    case 'moveTopic':
      // Lot 36: in front of a topic, or to the end (null); else one place, as before.
      if ('before' in raw && raw.dir == null) return { op: 'moveTopic', id: id(raw.id, 'topic'), before: raw.before == null ? null : id(raw.before, 'topic') };
      return { op: 'moveTopic', id: id(raw.id, 'topic'), dir: raw.dir === -1 ? -1 : 1 };
    case 'deleteTopic':
      return { op: 'deleteTopic', id: id(raw.id, 'topic') };
    case 'updateWriting':
      if (!isObj(raw.patch)) fail('Nothing to change.');
      return { op: 'updateWriting', patch: raw.patch as Partial<Writing> };
    default:
      return fail('Unknown change.');
  }
}

function place(board: Board, capsule: Capsule, topicId: string, beforeId: string | null) {
  const list = board.capsules.filter((x) => x.topic === topicId && x.id !== capsule.id).sort(byOrder);
  let idx = beforeId ? list.findIndex((x) => x.id === beforeId) : -1;
  if (idx < 0) idx = list.length;
  list.splice(idx, 0, capsule);
  capsule.topic = topicId;
  list.forEach((x, i) => { x.order = i; });
}

/**
 * Applies one change and returns the new board; the input is never modified. Returns the same
 * board object when the change does nothing. `at` and `by` are recorded in the capsule history.
 */
export function applyOp(board: Board, op: Op, ctx: { at: string; by: Actor }): Board {
  const b = structuredClone(board);
  const { at, by } = ctx;
  const topicOf = (id: string) => b.topics.find((t) => t.id === id);
  const capsuleOf = (id: string) => b.capsules.find((c) => c.id === id) ?? fail('That capsule no longer exists.');
  const log = (c: Capsule, note: string) => {
    c.history = [...(c.history ?? []), { at, by, note }].slice(-LIMITS.history);
    c.updatedAt = at;
  };

  switch (op.op) {
    case 'addCapsule': {
      const input = op.capsule;
      if (!ID_RE.test(input.id)) fail('That capsule id is not valid.');
      if (b.capsules.some((c) => c.id === input.id) || b.trash.some((c) => c.id === input.id)) {
        fail('A capsule with this id already exists.');
      }
      if (b.capsules.length >= LIMITS.capsules) fail(`A board holds at most ${LIMITS.capsules} capsules.`);
      const f = cleanFields(input as Record<string, unknown>);
      if (!f.title) fail('A capsule needs a title.');
      const topic = input.topic && topicOf(input.topic) ? input.topic : INBOX;
      // A capsule with written text is written, unless the change says otherwise.
      const c: Capsule = {
        id: input.id, title: f.title, type: f.type ?? 'idea', status: f.status ?? (f.text ? 'written' : 'new'), topic, order: 0,
        detail: f.detail ?? '', source: f.source ?? '', link: f.link ?? '', ref: f.ref ?? '', image: f.image ?? '',
        next: f.next ?? '', check: f.check ?? '', optional: f.optional ?? false, aiRequest: f.aiRequest ?? null,
        // Written only when set, so capsules without a library source look as they did in lot 1.
        ...(f.sourceId ? { sourceId: f.sourceId } : {}),
        ...(f.locator ? { locator: f.locator } : {}),
        ...(f.chart ? { chart: f.chart } : {}),
        ...(f.text ? { text: f.text } : {}),
        ...(f.tags?.length ? { tags: f.tags } : {}),
        ...(f.date ? { date: f.date } : {}),
        ...(f.ask ? { ask: f.ask } : {}),
        ...(f.display ? { display: f.display } : {}),
        ...(f.caption ? { caption: f.caption } : {}),
        ...(f.connector ? { connector: f.connector } : {}),
        origin: by, createdAt: at, updatedAt: at, history: [],
      };
      b.capsules.push(c);
      place(b, c, topic, input.before ?? null);
      log(c, 'Added');
      break;
    }
    case 'updateCapsule': {
      const c = capsuleOf(op.id);
      const patch = cleanFields(op.patch as Record<string, unknown>);
      // A capsule that gets its text is written by itself (lot 4), unless the change sets a status.
      if (patch.text && !c.text && !('status' in patch) && c.status !== 'written') patch.status = 'written';
      const changed = (Object.keys(patch) as (keyof CapsuleFields)[])
        .filter((k) => JSON.stringify(blank(c[k])) !== JSON.stringify(blank(patch[k])));
      if (!changed.length) return board;
      const notes: string[] = [];
      if (changed.includes('status')) notes.push(`Status: ${STATUS_LABEL[patch.status!]}`);
      if (changed.includes('aiRequest')) {
        notes.push(patch.aiRequest === 'waiting' ? 'Asked AI to enhance' : patch.aiRequest === 'done' ? 'Enhanced by AI' : 'AI request withdrawn');
      }
      // Lot 31: the request's words go with the request, said once.
      const asking = changed.includes('aiRequest');
      const edited = changed.filter((k) => k !== 'status' && k !== 'aiRequest' && !(asking && k === 'ask')).map((k) => FIELD_LABEL[k] ?? k);
      if (edited.length) notes.push(`Edited ${edited.join(', ')}`);
      Object.assign(c, patch);
      // A removed chart or text leaves no trace, as on capsules that never had one.
      if (c.chart == null) delete c.chart;
      if (!c.text) delete c.text;
      if (!c.tags?.length) delete c.tags;
      if (!c.date) delete c.date;
      if (!c.ask) delete c.ask;
      if (c.display == null) delete c.display;
      if (!c.caption) delete c.caption;
      if (!c.connector) delete c.connector;
      const note = notes.join(' · ');
      const last = c.history?.at(-1);
      // Typing makes a change at every pause: the same person's text edits merge into one line.
      if (note === 'Edited text' && last?.note === note && last.by.id === by.id && last.by.kind === by.kind
        && Date.parse(at) - Date.parse(last.at) < TEXT_EDIT_MERGE_MS) {
        c.history = [...c.history.slice(0, -1), { at, by, note }];
        c.updatedAt = at;
      } else log(c, note);
      break;
    }
    case 'moveCapsule': {
      const c = capsuleOf(op.id);
      const t = topicOf(op.topic) ?? fail('That topic no longer exists.');
      const from = c.topic;
      const before = op.before && op.before !== c.id ? op.before : null;
      const list = b.capsules.filter((x) => x.topic === t.id).sort(byOrder);
      const nextId = list[list.findIndex((x) => x.id === c.id) + 1]?.id ?? null;
      if (from === t.id && (before === nextId || op.before === c.id)) return board;
      place(b, c, t.id, before);
      if (from !== t.id) log(c, `Moved to “${t.title}”`);
      break;
    }
    case 'deleteCapsule': {
      const c = capsuleOf(op.id);
      b.capsules = b.capsules.filter((x) => x.id !== c.id);
      b.trash = [...b.trash, { ...c, deletedAt: at, deletedBy: by }].slice(-LIMITS.trash);
      break;
    }
    case 'restoreCapsule': {
      const idx = b.trash.findIndex((x) => x.id === op.id);
      if (idx < 0) fail('That capsule is not in the trash.');
      const [{ deletedAt: _a, deletedBy: _b, ...c }] = b.trash.splice(idx, 1);
      if (!topicOf(c.topic)) c.topic = INBOX;
      b.capsules.push(c);
      place(b, c, c.topic, null);
      log(c, 'Restored from the trash');
      break;
    }
    case 'addTopic': {
      if (!ID_RE.test(op.topic.id)) fail('That topic id is not valid.');
      if (topicOf(op.topic.id)) fail('A topic with this id already exists.');
      if (b.topics.length >= LIMITS.topics) fail(`A board holds at most ${LIMITS.topics} topics.`);
      const title = cleanText('title', op.topic.title) || fail('A topic needs a name.');
      b.topics.push({ id: op.topic.id, title, blurb: cleanText('blurb', op.topic.blurb ?? '') });
      break;
    }
    case 'updateTopic': {
      const t = topicOf(op.id) ?? fail('That topic no longer exists.');
      const next: Topic = { ...t };
      const p = op.patch as Record<string, unknown>;
      if ('title' in p) next.title = cleanText('title', p.title) || fail('A topic needs a name.');
      if ('blurb' in p) next.blurb = cleanText('blurb', p.blurb);
      // Lot 36: its title in the piece, a hidden heading, a new page. Unset ones leave no trace.
      if ('heading' in p) {
        const h = cleanText('title', p.heading);
        if (h) next.heading = h; else delete next.heading;
      }
      for (const k of ['hideHeading', 'newPage'] as const) {
        if (!(k in p)) continue;
        if (p[k] != null && typeof p[k] !== 'boolean') fail(`${k === 'hideHeading' ? 'Hiding the heading' : 'A new page'} is true or false.`);
        if (p[k]) next[k] = true; else delete next[k];
      }
      if (op.id === INBOX && (next.heading || next.hideHeading || next.newPage)) fail('The Unsorted area is not part of the piece.');
      if (JSON.stringify(next) === JSON.stringify(t)) return board;
      const i = b.topics.indexOf(t);
      b.topics[i] = next;
      break;
    }
    case 'moveTopic': {
      const i = b.topics.findIndex((t) => t.id === op.id);
      if (i < 0) fail('That topic no longer exists.');
      if (b.topics[i].id === INBOX) return board;
      if (op.dir == null) {
        // Lot 36: in front of another topic, or to the end. Unsorted stays first.
        if (op.before === op.id) return board;
        if (op.before === INBOX) fail('Unsorted stays first.');
        const rest = b.topics.filter((t) => t.id !== op.id);
        const at = op.before == null ? rest.length : rest.findIndex((t) => t.id === op.before);
        if (at < 0) fail('That topic no longer exists.');
        rest.splice(at, 0, b.topics[i]);
        if (rest.every((t, k) => t === b.topics[k])) return board;
        b.topics = rest;
        break;
      }
      const j = i + (op.dir < 0 ? -1 : 1);
      if (j < 0 || j >= b.topics.length || b.topics[j].id === INBOX) return board;
      [b.topics[i], b.topics[j]] = [b.topics[j], b.topics[i]];
      break;
    }
    case 'deleteTopic': {
      if (op.id === INBOX) fail('The Unsorted area cannot be deleted.');
      if (!topicOf(op.id)) return board;
      if (b.capsules.some((c) => c.topic === op.id)) fail('Move or delete its capsules first.');
      b.topics = b.topics.filter((t) => t.id !== op.id);
      break;
    }
    case 'updateWriting': {
      let patch: Partial<Writing>;
      try {
        patch = cleanWriting(op.patch);
      } catch (e) {
        if (e instanceof WritingError) fail(e.message);
        throw e;
      }
      const now = writingOf(b);
      const next: Partial<Writing> = { ...now, ...patch };
      // Lot 36: an emptied front matter field leaves no trace, as on boards that never set it.
      for (const k of FRONT_KEYS) if (!next[k] || (Array.isArray(next[k]) && !next[k].length)) delete next[k];
      // Lot 26: a layout change is merged into what the board stores, not put in its place.
      if (patch.layout) {
        const layout = storedLayout(now.layout, patch.layout);
        if (layout) next.layout = layout; else delete next.layout;
      }
      // A board from before lot 6 keeps no language until one is chosen, so its AI still
      // writes in the language of the material (writingOf reads it as English).
      const unchosen = !b.writing?.language;
      if (unchosen && !('language' in patch)) delete next.language;
      // Choosing English on such a board is a change, though it already read as English.
      const choosing = unchosen && 'language' in patch;
      // Compared key by key: the language put back at the end must not make a change of nothing one.
      const was = now as Record<string, unknown>;
      const will = { ...next, language: next.language ?? now.language } as Record<string, unknown>;
      const same = [...new Set([...Object.keys(was), ...Object.keys(will)])].every((k) => JSON.stringify(was[k]) === JSON.stringify(will[k]));
      if (b.writing && !choosing && same) return board;
      b.writing = next as Writing;
      break;
    }
    default:
      fail('Unknown change.');
  }
  b.updatedAt = at;
  return b;
}
