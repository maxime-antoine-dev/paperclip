// AI on a board (lot 3): the providers a person can connect, how a board is shown to an AI,
// and how the changes an AI proposes are told in plain words. Shared by the API, which
// talks to the AI, and the web app, which shows the proposals. Deterministic, like ops.ts.

import { layoutChangeParts, type LayoutPatch } from './layout.ts';
import { notesIn, parseMarkdown } from './markdown.ts';
import { INBOX, KINDS, STATUSES, type Actor, type Board, type Capsule, type Topic } from './model.ts';
import type { Op } from './ops.ts';

export const AI_PROVIDERS = [
  { id: 'anthropic', label: 'Anthropic (Claude)', needsKey: true, keyPlaceholder: 'sk-ant-…', keyUrl: 'https://console.anthropic.com/settings/keys' },
  { id: 'openai', label: 'OpenAI', needsKey: true, keyPlaceholder: 'sk-…', keyUrl: 'https://platform.openai.com/api-keys' },
  { id: 'openrouter', label: 'OpenRouter', needsKey: true, keyPlaceholder: 'sk-or-…', keyUrl: 'https://openrouter.ai/settings/keys' },
  { id: 'ollama', label: 'Ollama on this server', needsKey: false, keyPlaceholder: '', keyUrl: '' },
] as const;

export type AiProviderId = (typeof AI_PROVIDERS)[number]['id'];
export const AI_PROVIDER_IDS: ReadonlySet<string> = new Set(AI_PROVIDERS.map((p) => p.id));
export const AI_PROVIDER_LABEL = Object.fromEntries(AI_PROVIDERS.map((p) => [p.id, p.label])) as Record<AiProviderId, string>;

/** Models that only embed, draw, speak or listen: never offered for chat. */
const NOT_FOR_CHAT = /embed|whisper|tts|dall-e|image|audio|realtime|transcribe|moderation|speech|rerank/i;
/**
 * OpenAI's own models that its chat completions do not take: video, the old completion
 * models, and those only its Responses API runs. Through OpenRouter, they chat.
 */
const OPENAI_NOT_FOR_CHAT = /sora|davinci|babbage|codex|deep-research|computer-use|-pro($|-)/i;

/** The models a person can chat with, among those a provider lists. */
export function chatModels(ids: readonly string[], provider?: AiProviderId): string[] {
  return ids.filter((id) => !NOT_FOR_CHAT.test(id) && !(provider === 'openai' && OPENAI_NOT_FOR_CHAT.test(id)));
}

/** The model a new connection starts with, among those its key can use. */
export function suggestedModel(provider: AiProviderId, ids: readonly string[]): string | null {
  const usable = chatModels(ids, provider);
  const prefer: Record<AiProviderId, readonly string[]> = {
    anthropic: ['claude-opus-5-5', 'claude-sonnet-5-5'],
    openai: [],
    openrouter: ['anthropic/claude-opus-5-5', 'anthropic/claude-sonnet-5-5'],
    ollama: [],
  };
  // OpenAI lists its newest first: its newest plain GPT (gpt-5, gpt-5.1), not a variant.
  const flagship = provider === 'openai' ? usable.find((m) => /^gpt-\d+(\.\d+)?$/.test(m)) : undefined;
  return prefer[provider].find((m) => usable.includes(m)) ?? flagship ?? usable[0] ?? null;
}

/** Who an AI change is credited to: the provider and model, never a person. */
export function aiActor(provider: AiProviderId, model: string): Actor {
  const short = model.includes('/') ? model.slice(model.lastIndexOf('/') + 1) : model;
  const name = provider === 'anthropic' || model.startsWith('anthropic/') ? `Claude (${short})` : `AI (${short})`;
  return { kind: 'ai', id: `ai:${provider}:${model}`.slice(0, 120), name };
}

/** An AI app connected through MCP, credited by the name it registered with. */
export function appActor(clientId: string, clientName: string): Actor {
  return { kind: 'ai', id: `app:${clientId}`.slice(0, 120), name: (clientName || 'AI app').slice(0, 80) };
}

const KIND_LABEL: Record<string, string> = Object.fromEntries(KINDS.map((k) => [k.id, k.label]));
const STATUS_LABEL: Record<string, string> = Object.fromEntries(STATUSES.map((s) => [s.id, s.label]));

const oneLine = (s: string) => s.replace(/\s+/g, ' ').trim();
const cut = (s: string, n: number) => (s.length > n ? `${s.slice(0, n - 1)}…` : s);

/**
 * The board as text for an AI: topics in order, each with its capsules, their kind,
 * status, marks, a start of the detail, and the source they cite (`cites` gives a short
 * citation per source id). Over `budget` characters, details are cut shorter, then left
 * out; `truncated` says so, and the AI can read capsules in full with a tool.
 */
export function boardOutline(
  board: Board,
  cites: ReadonlyMap<string, string>,
  budget = 40_000,
): { text: string; truncated: boolean } {
  for (const detail of [240, 80, 0]) {
    const text = outline(board, cites, detail);
    if (text.length <= budget) return { text, truncated: detail < 240 };
  }
  const text = outline(board, cites, 0);
  return { text: `${text.slice(0, budget)}\n… (the rest of the board is cut off)`, truncated: true };
}

function outline(board: Board, cites: ReadonlyMap<string, string>, detail: number): string {
  const lines: string[] = [];
  const byTopic = new Map<string, Capsule[]>();
  for (const c of board.capsules) {
    const list = byTopic.get(c.topic) ?? [];
    list.push(c);
    byTopic.set(c.topic, list);
  }
  // The inbox is a topic like the others (id "inbox"); a capsule whose topic is missing is
  // shown under its id rather than lost.
  const known = new Set(board.topics.map((t) => t.id));
  const orphans = [...byTopic.keys()].filter((id) => !known.has(id)).sort();
  const topics: Topic[] = [...board.topics, ...orphans.map((id) => ({ id, title: id, blurb: '' }))];
  for (const t of topics) {
    const caps = (byTopic.get(t.id) ?? []).slice().sort((a, b) => a.order - b.order);
    if (t.id === INBOX && !caps.length) continue;
    const what = t.id === INBOX ? ' (the inbox: material not sorted yet)' : t.blurb ? ` (${cut(oneLine(t.blurb), 200)})` : '';
    // Lot 36: how the section shows in the piece.
    const shows = [
      t.heading ? `titled “${oneLine(t.heading)}” in the piece` : '', t.hideHeading ? 'heading hidden' : '', t.newPage ? 'starts a new page' : '',
    ].filter(Boolean);
    lines.push(`## Topic ${t.id}: ${oneLine(t.title)}${what}${shows.length ? ` [${shows.join(' · ')}]` : ''}`);
    if (!caps.length) lines.push('(no capsules)');
    for (const c of caps) {
      const marks = [KIND_LABEL[c.type] ?? c.type, STATUS_LABEL[c.status] ?? c.status];
      if (c.check) marks.push(`to check: ${cut(oneLine(c.check), 80)}`);
      // Lot 31: what the person asks an AI to do with it, until an app finishes it.
      if (c.aiRequest === 'waiting') marks.push(c.ask ? `request for the AI: ${cut(oneLine(c.ask), 200)}` : 'request for the AI: enhance it');
      if (c.optional) marks.push('optional');
      if (c.chart) marks.push(`${c.chart.kind} chart${c.chart.y.length ? ` of ${c.chart.y.join(', ')}` : ''}`);
      // Lot 25: a picture on the capsule, or one an imported board names but nobody uploaded.
      if (c.image) marks.push(c.image.startsWith('file:') || c.image.startsWith('https://') ? 'picture' : 'picture not uploaded');
      // Lot 27: the notes written in the text.
      const notes = c.text ? notesIn(parseMarkdown(c.text)).length : 0;
      if (notes) marks.push(notes === 1 ? '1 note' : `${notes} notes`);
      // Lot 36: its figure's caption, and how it follows from the capsule before.
      if (c.caption) marks.push(`caption: ${cut(oneLine(c.caption), 120)}`);
      if (c.connector) marks.push(`connector: ${cut(oneLine(c.connector), 120)}`);
      // Lot 30: what looks inconsistent, for the AI to put right.
      for (const issue of capsuleIssues(c)) if (issue !== 'not-uploaded') marks.push(`warning: ${ISSUE_MARK[issue]}`);
      let line = `- ${c.id} [${marks.join(' · ')}] ${oneLine(c.title)}`;
      if (detail && c.detail) line += `: ${cut(oneLine(c.detail), detail)}`;
      // The written text (lot 4): its start while the budget allows, else how long it is.
      if (c.text) line += detail ? ` — written: “${cut(oneLine(c.text), detail)}”` : ` — written (${c.text.length} characters)`;
      const cite = c.sourceId ? cites.get(c.sourceId) : undefined;
      if (cite) line += ` (cites ${cite}${c.locator ? `, ${oneLine(c.locator)}` : ''}; source ${c.sourceId})`;
      else if (c.source) line += ` (source: ${cut(oneLine(c.source), 120)})`;
      lines.push(line);
    }
  }
  if (!lines.length) lines.push('(the board is empty)');
  return lines.join('\n');
}

/**
 * What looks inconsistent on a capsule (lot 30): never refused, but said to AI apps after
 * their changes and marked in the outline they read, so they put it right.
 */
export type CapsuleIssue = 'written-empty' | 'no-source' | 'no-picture' | 'no-figure' | 'not-uploaded' | 'chart-no-data' | 'locator-alone';

const SHOWN = /^(file:|https:\/\/)/;

export function capsuleIssues(c: Capsule): CapsuleIssue[] {
  const out: CapsuleIssue[] = [];
  const figure = SHOWN.test(c.image) || Boolean(c.chart && c.sourceId);
  if (c.status === 'written' && !c.text?.trim() && !figure) out.push('written-empty');
  if ((c.type === 'quote' || c.type === 'study' || c.type === 'external') && !c.sourceId && !c.source.trim() && !c.link.trim()) out.push('no-source');
  if (c.type === 'picture' && !c.image) out.push('no-picture');
  if (c.type === 'figure' && !c.chart && !c.image) out.push('no-figure');
  if (c.image && !SHOWN.test(c.image)) out.push('not-uploaded');
  if (c.chart && !c.sourceId) out.push('chart-no-data');
  if (c.locator && !c.sourceId && !c.source.trim()) out.push('locator-alone');
  return out;
}

/** An issue in a few words, for the outline. */
const ISSUE_MARK: Record<CapsuleIssue, string> = {
  'written-empty': 'marked written, no text', 'no-source': 'no source', 'no-picture': 'no picture yet', 'no-figure': 'no chart or picture yet',
  'not-uploaded': 'picture not uploaded', 'chart-no-data': 'chart without its table', 'locator-alone': 'a page with no source',
};

/** An issue with what puts it right, for an AI app that just made the change. */
const ISSUE_TEXT: Record<CapsuleIssue, string> = {
  'written-empty': 'is marked written but has no text: give it its text, or another status',
  'no-source': 'cites no source: find it with search_library or add it with add_source, then set sourceId',
  'no-picture': 'has no picture yet: add_image puts one on',
  'no-figure': 'has no chart or picture yet: make_chart or add_image',
  'not-uploaded': 'names a picture that was never uploaded: add_image puts it on',
  'chart-no-data': 'has a chart but cites no table: make_chart draws it from one',
  'locator-alone': 'gives a page or place but no source',
};

/**
 * What the changes leave inconsistent on the capsules they touched (lot 30), in words for
 * the AI app that made them, with the capsule's title and id. A capsule left in the inbox
 * is said too: the inbox is not part of the piece.
 */
export function changeWarnings(board: Board, ops: readonly Op[]): string[] {
  const touched = new Set<string>();
  const placed = new Set<string>();
  for (const op of ops) {
    if (op.op === 'addCapsule') { touched.add(op.capsule.id); placed.add(op.capsule.id); }
    else if (op.op === 'updateCapsule' || op.op === 'restoreCapsule') touched.add(op.id);
    else if (op.op === 'moveCapsule') { touched.add(op.id); placed.add(op.id); }
  }
  const out: string[] = [];
  const others = board.topics.some((t) => t.id !== INBOX);
  for (const id of touched) {
    const c = board.capsules.find((x) => x.id === id);
    if (!c) continue;
    const issues = capsuleIssues(c).map((i) => ISSUE_TEXT[i]);
    if (others && placed.has(id) && c.topic === INBOX) issues.push('is in the inbox, which is not part of the piece: move it to a topic');
    for (const issue of issues) out.push(`${quoted(c.title)} (${c.id}) ${issue}.`);
  }
  return out;
}

const quoted = (s: string) => `“${cut(oneLine(s), 70)}”`;

/**
 * Each change in plain words, against the board it applies to (changes earlier in the list
 * may add the topic a later one uses). For proposal cards and their history.
 */
export function describeOps(board: Board, ops: readonly Op[]): string[] {
  const topics = new Map<string, string>([[INBOX, 'Inbox'], ...board.topics.map((t) => [t.id, t.title] as [string, string])]);
  const caps = new Map(board.capsules.map((c) => [c.id, c.title]));
  const topicName = (id: string) => quoted(topics.get(id) ?? id);
  const capName = (id: string) => quoted(caps.get(id) ?? id);
  return ops.map((op) => {
    switch (op.op) {
      case 'addTopic':
        topics.set(op.topic.id, op.topic.title);
        return `Add the topic ${quoted(op.topic.title)}`;
      case 'updateTopic': {
        const before = topicName(op.id);
        if (op.patch.title !== undefined) topics.set(op.id, op.patch.title);
        if (Object.keys(op.patch).every((k) => k === 'title')) return `Rename the topic ${before} to ${quoted(op.patch.title ?? '')}`;
        if (Object.keys(op.patch).every((k) => k === 'blurb')) return `Change the description of ${before}`;
        // Lot 36: how the section shows in the piece, with a new name said too.
        const parts = [
          op.patch.title !== undefined ? `renamed to ${quoted(op.patch.title)}` : '',
          op.patch.blurb !== undefined ? 'description' : '', op.patch.heading !== undefined ? 'title in the piece' : '',
          op.patch.hideHeading !== undefined ? (op.patch.hideHeading ? 'heading hidden' : 'heading shown') : '',
          op.patch.newPage !== undefined ? (op.patch.newPage ? 'starts a new page' : 'no new page') : '',
        ].filter(Boolean);
        return `Change ${before}: ${parts.join(', ') || 'nothing'}`;
      }
      case 'moveTopic':
        if (op.dir == null) return op.before ? `Move the topic ${topicName(op.id)} before ${topicName(op.before)}` : `Move the topic ${topicName(op.id)} to the end`;
        return `Move the topic ${topicName(op.id)} ${op.dir < 0 ? 'up' : 'down'}`;
      case 'deleteTopic':
        return `Delete the topic ${topicName(op.id)} (its capsules go to the inbox)`;
      case 'addCapsule': {
        const c = op.capsule as { id: string; title?: unknown; type?: unknown; topic?: unknown };
        const title = typeof c.title === 'string' ? c.title : '';
        caps.set(c.id, title);
        const kind = typeof c.type === 'string' && KIND_LABEL[c.type] ? ` (${KIND_LABEL[c.type].toLowerCase()})` : '';
        return `Add ${quoted(title)}${kind} to ${topicName(typeof c.topic === 'string' && c.topic ? c.topic : INBOX)}`;
      }
      case 'updateCapsule': {
        const fields = Object.keys(op.patch);
        const before = capName(op.id);
        if (typeof op.patch.title === 'string') caps.set(op.id, op.patch.title);
        if (fields.length === 1 && fields[0] === 'status') return `Mark ${before} as ${(STATUS_LABEL[String(op.patch.status)] ?? String(op.patch.status)).toLowerCase()}`;
        return `Edit ${before}: ${fields.join(', ')}`;
      }
      case 'moveCapsule':
        return `Move ${capName(op.id)} to ${topicName(op.topic)}`;
      case 'deleteCapsule':
        return `Move ${capName(op.id)} to the trash`;
      case 'restoreCapsule':
        return `Restore ${capName(op.id)} from the trash`;
      case 'updateWriting': {
        const { layout, ...rest } = op.patch as { layout?: LayoutPatch } & Record<string, unknown>;
        const parts = [...Object.keys(rest), ...(layout ? layoutChangeParts(layout).map((p) => `layout (${p})`) : [])];
        return `Change the writing settings: ${parts.join(', ')}`;
      }
      default:
        return 'A change';
    }
  });
}
