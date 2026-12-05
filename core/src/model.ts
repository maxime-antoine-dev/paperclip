// The board: topics (the sections of a piece of writing) holding capsules (one piece of
// material each: a quote, an event, a study, a figure, an idea...). Shared by the browser
// and the server, which apply every change with the same code (see ops.ts).

import type { Chart } from './charts.ts';
import type { CapsuleDisplay } from './layout.ts';
import type { Writing } from './writing.ts';

export const KINDS = [
  { id: 'event', label: 'Event', group: 'material' },
  { id: 'quote', label: 'Quote', group: 'material' },
  { id: 'picture', label: 'Picture or artwork', group: 'material' },
  { id: 'study', label: 'Study by others', group: 'others' },
  { id: 'external', label: 'Graph or data by others', group: 'others' },
  { id: 'analysis', label: 'Own analysis', group: 'own' },
  { id: 'figure', label: 'Own graph or table', group: 'own' },
  { id: 'text', label: 'Text to write', group: 'material' },
  { id: 'idea', label: 'Idea or question', group: 'material' },
] as const;

export const STATUSES = [
  { id: 'new', label: 'Not started', help: 'An idea. Nothing done yet.' },
  { id: 'todo', label: 'To do', help: 'Decided. The work has not started.' },
  { id: 'progress', label: 'In progress', help: 'Being researched, computed or drafted.' },
  { id: 'ready', label: 'Ready', help: 'The material exists. Not written up yet.' },
  { id: 'written', label: 'Written', help: 'In the draft.' },
] as const;

export type KindId = (typeof KINDS)[number]['id'];
export type KindGroup = (typeof KINDS)[number]['group'];
export type StatusId = (typeof STATUSES)[number]['id'];

/** Who made a change. AI actors arrive with the AI lot; imported boards may already carry them. */
export type Actor = { kind: 'user' | 'ai'; id: string; name: string };

export type HistoryEntry = { at: string; by: Actor; note: string };

/**
 * Set when someone asked an AI to work on the capsule: `waiting`, then `done` once an AI
 * app finished it (lot 31, `finish_request`). What was asked is `ask`.
 */
export type AiRequest = null | 'waiting' | 'done';

export type CapsuleFields = {
  title: string;
  type: KindId;
  status: StatusId;
  detail: string;
  source: string;
  link: string;
  /** Internal reference: a file, table or figure name in the author's own material. */
  ref: string;
  /** "file:<upload id>", an https link, or a bare file name from an imported board (not uploaded yet). */
  image: string;
  next: string;
  check: string;
  optional: boolean;
  aiRequest: AiRequest;
  /**
   * A source in someone's library (lot 2). Absent, or '', on capsules with no library source,
   * which includes every capsule saved before lot 2. `source` and `link` stay for free text.
   */
  sourceId?: string;
  /** Where in that source: a page, a chapter, a timestamp. Absent before lot 2. */
  locator?: string;
  /**
   * A chart drawn from the dataset the capsule cites (lot 8): its settings, never a picture
   * (see charts.ts). Absent on capsules without one, which includes every capsule saved
   * before lot 8.
   */
  chart?: Chart;
  /**
   * The capsule's written text in the piece (lot 4), in the small Markdown of markdown.ts.
   * Absent on capsules with none, which includes every capsule saved before lot 4.
   */
  text?: string;
  /**
   * Short words to find the capsule by, on its board and across projects (lot 6). Absent
   * when there are none, which includes every capsule saved before lot 6.
   */
  tags?: string[];
  /**
   * When it happened, for the timeline (lot 6): a year, a month or a day (`2019`,
   * `2019-05`, `2019-05-14`). Absent when there is none.
   */
  date?: string;
  /**
   * What the person asks an AI to do with the capsule (lot 31), with `aiRequest`. Absent
   * when nothing was asked in words, which includes every capsule saved before lot 31.
   */
  ask?: string;
  /**
   * How its figure sits, over the layout's (its width, its side), and a page break before
   * its block (lot 34). Absent when it follows the layout, which includes every capsule
   * saved before lot 34.
   */
  display?: CapsuleDisplay;
  /**
   * The figure's caption in the piece (lot 36), after its number, in place of the capsule's
   * title. Absent when there is none, which includes every capsule saved before lot 36.
   */
  caption?: string;
  /**
   * How the capsule follows from the one before it in the piece (lot 36): a note for the
   * writer, shown above its block in Write mode, never printed. Absent when there is none,
   * which includes every capsule saved before lot 36.
   */
  connector?: string;
};

export type Capsule = CapsuleFields & {
  id: string;
  topic: string;
  order: number;
  origin: Actor;
  createdAt: string;
  updatedAt: string;
  history: HistoryEntry[];
};

export type TrashedCapsule = Capsule & { deletedAt: string; deletedBy: Actor };

/**
 * A topic is a section of the piece. Lot 36 added `heading` (its title in the piece, over
 * the name on the board), `hideHeading` (its text runs on from the section before, with no
 * heading, number or line in the contents) and `newPage` (it starts a new page). All three
 * are absent when unset, which includes every topic saved before lot 36.
 */
export type Topic = { id: string; title: string; blurb: string; heading?: string; hideHeading?: boolean; newPage?: boolean };

/** What `updateTopic` may change (lot 36 added the last three). */
export type TopicPatch = { title?: string; blurb?: string; heading?: string; hideHeading?: boolean; newPage?: boolean };

export type Board = {
  schema: 1;
  topics: Topic[];
  capsules: Capsule[];
  trash: TrashedCapsule[];
  updatedAt?: string;
  /** The writing settings (lot 4). Absent on boards made before lot 4, which get the defaults. */
  writing?: Writing;
};

export type Role = 'owner' | 'editor' | 'viewer';

export const INBOX = 'inbox';

export const LIMITS = {
  text: {
    title: 160, detail: 20000, source: 1000, link: 1000, ref: 400, next: 2000, check: 2000, image: 400, blurb: 2000,
    locator: 200, text: 20000, ask: 1000, caption: 1000, connector: 1000,
  },
  /** Tags per capsule, and characters per tag (lot 6). */
  tags: 20,
  tag: 40,
  capsules: 5000,
  topics: 200,
  history: 40,
  trash: 300,
  /** Serialized board, in bytes. */
  boardBytes: 5_000_000,
  opsPerRequest: 100,
} as const;

export const ID_RE = /^[a-z0-9][a-z0-9-]{1,63}$/;
/** Source ids are made by the server (src_...), so they follow its alphabet, not ID_RE. */
export const SOURCE_ID_RE = /^[A-Za-z0-9_-]{1,64}$/;

export const KIND_IDS: ReadonlySet<string> = new Set(KINDS.map((k) => k.id));
export const STATUS_IDS: ReadonlySet<string> = new Set(STATUSES.map((s) => s.id));

export function newId(prefix: string): string {
  const bytes = new Uint8Array(9);
  crypto.getRandomValues(bytes);
  let s = '';
  for (const b of bytes) s += (b % 36).toString(36);
  return `${prefix}-${Date.now().toString(36)}${s}`;
}

/** Deterministic everywhere (no locale compare), so browser and server order capsules alike. */
export function byOrder(a: { order?: number; id: string }, b: { order?: number; id: string }): number {
  return (a.order ?? 0) - (b.order ?? 0) || (a.id < b.id ? -1 : a.id > b.id ? 1 : 0);
}

/** The title of a new board's first topic, where capsules land until sorted: French for a French piece (lot 6). */
export const inboxTitle = (language?: string) => (language === 'fr' ? 'À trier' : 'Unsorted');

export function emptyBoard(topics: readonly { id: string; title: string; blurb?: string }[] = [], writing?: Writing): Board {
  return {
    schema: 1,
    topics: [{ id: INBOX, title: inboxTitle(writing?.language), blurb: '' }, ...topics.map((t) => ({ blurb: '', ...t }))],
    capsules: [],
    trash: [],
    ...(writing ? { writing } : {}),
  };
}

/** The library sources a board points to, including from its trash, since those can be restored. */
export function sourceIdsOf(board: Board): Set<string> {
  const ids = new Set<string>();
  for (const c of board.capsules) if (c.sourceId) ids.add(c.sourceId);
  for (const c of board.trash) if (c.sourceId) ids.add(c.sourceId);
  return ids;
}

export type Summary = {
  capsules: number;
  topics: number;
  byStatus: Record<StatusId, number>;
  toCheck: number;
  aiWaiting: number;
};

export function summarize(board: Board): Summary {
  const byStatus = Object.fromEntries(STATUSES.map((s) => [s.id, 0])) as Record<StatusId, number>;
  let toCheck = 0;
  let aiWaiting = 0;
  for (const c of board.capsules) {
    byStatus[c.status] = (byStatus[c.status] ?? 0) + 1;
    if (c.check) toCheck += 1;
    if (c.aiRequest === 'waiting') aiWaiting += 1;
  }
  return { capsules: board.capsules.length, topics: board.topics.length, byStatus, toCheck, aiWaiting };
}
