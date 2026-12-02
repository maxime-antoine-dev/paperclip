// The board: topics (the sections of a piece of writing) holding capsules (one piece of
// material each: a quote, an event, a study, a figure, an idea...). Shared by the browser
// and the server, which apply every change with the same code (see ops.ts).

import type { Chart } from './charts.ts';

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

/** Set when someone asked an AI assistant to enhance the capsule (processed from lot 3 on). */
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

export type Topic = { id: string; title: string; blurb: string };

export type Board = {
  schema: 1;
  topics: Topic[];
  capsules: Capsule[];
  trash: TrashedCapsule[];
  updatedAt?: string;
};

export type Role = 'owner' | 'editor' | 'viewer';

export const INBOX = 'inbox';

export const LIMITS = {
  text: {
    title: 160, detail: 20000, source: 1000, link: 1000, ref: 400, next: 2000, check: 2000, image: 400, blurb: 2000,
    locator: 200,
  },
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

export function emptyBoard(topics: { id: string; title: string; blurb?: string }[] = []): Board {
  return {
    schema: 1,
    topics: [{ id: INBOX, title: 'Unsorted', blurb: '' }, ...topics.map((t) => ({ blurb: '', ...t }))],
    capsules: [],
    trash: [],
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

export const TEMPLATES = [
  { id: 'blank', label: 'Blank', topics: [] },
  {
    id: 'article',
    label: 'Article or essay',
    topics: [
      { id: 'hook', title: 'The hook', blurb: 'The opening: a scene, a quote, a number.' },
      { id: 'context', title: 'Context', blurb: 'What the reader needs to know first.' },
      { id: 'method', title: 'Data and method', blurb: 'Where the evidence comes from.' },
      { id: 'findings', title: 'Findings', blurb: '' },
      { id: 'counter', title: 'Counter-arguments', blurb: 'The best case against the argument.' },
      { id: 'conclusion', title: 'What remains', blurb: '' },
    ],
  },
] as const;

export type TemplateId = (typeof TEMPLATES)[number]['id'];
