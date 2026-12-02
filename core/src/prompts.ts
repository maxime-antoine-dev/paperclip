// Writing prompts (lot 4): the built-in ones and the checks a custom one goes through, the
// variables a prompt can use, and how they are filled from the board. The API fills them
// for drafts and checks; the browser fills them the same way for a prompt that goes to the
// project chat.

import { inlineText, parseMarkdown, plainText } from './markdown.ts';
import { INBOX, KINDS, byOrder, type Board, type Capsule } from './model.ts';
import { assemblePiece, noteText, presetOf, writingOf, type CiteSource } from './writing.ts';

/** Where a prompt is offered: on one block, on a section, or on the whole piece. */
export type PromptScope = 'block' | 'topic' | 'piece';
/**
 * What it answers: block texts to accept, "to check" notes to accept, or a message to the
 * project chat, which may propose board changes (an outline).
 */
export type PromptAnswer = 'text' | 'check' | 'chat';

export type PromptDef = { id: string; name: string; help: string; scope: PromptScope[]; answers: PromptAnswer; body: string };

export const PROMPT_LIMITS = { name: 80, body: 8000, perAccount: 100 } as const;

export const PROMPT_SCOPES: { id: PromptScope; label: string }[] = [
  { id: 'block', label: 'A block' },
  { id: 'topic', label: 'A section' },
  { id: 'piece', label: 'The whole piece' },
];

export const PROMPT_ANSWERS: { id: PromptAnswer; label: string; help: string }[] = [
  { id: 'text', label: 'Text for the blocks', help: 'Each block gets a suggested text to accept, edit or reject.' },
  { id: 'check', label: 'Notes to check', help: 'Each block may get a "to check" note to accept or reject.' },
  { id: 'chat', label: 'A message to the chat', help: 'Sent to the project chat, which can answer or propose board changes.' },
];

export const PROMPT_VARIABLES: { id: string; help: string }[] = [
  { id: 'topic', help: 'the section: its title and description' },
  { id: 'capsules', help: 'the capsules it runs on, with their material, citations and ids' },
  { id: 'sources', help: 'the sources those capsules cite, in full' },
  { id: 'text', help: 'their written text so far' },
  { id: 'outline', help: 'the whole piece: its sections and the titles of their capsules' },
  { id: 'style', help: "the project's style notes" },
  { id: 'length', help: 'the length aimed at, and the length so far' },
];

export const BUILT_IN_PROMPTS: PromptDef[] = [
  {
    id: 'draft', name: 'Draft', help: 'Write each block from its material and source.', scope: ['block', 'topic', 'piece'], answers: 'text',
    body: 'Write the text of each capsule of the section “{{topic}}”, from its material, as a paragraph or two of the piece. Keep to what the material and its source say. Where a capsule has text already, improve it rather than starting again.\n\nThe piece so far:\n{{outline}}\n\nStyle: {{style}}\nLength: {{length}}\n\n{{capsules}}',
  },
  {
    id: 'introduction', name: 'Introduction', help: 'An opening for the whole piece, in this block.', scope: ['block'], answers: 'text',
    body: 'Write the introduction of the piece in this block: draw the reader in, say what the piece is about and where it goes, without giving everything away.\n\nThe piece:\n{{outline}}\n\nStyle: {{style}}\n\n{{capsules}}',
  },
  {
    id: 'conclusion', name: 'Conclusion', help: 'A closing for the whole piece, in this block.', scope: ['block'], answers: 'text',
    body: 'Write the conclusion of the piece in this block: what the reader should take away, and what remains open. Do not repeat the piece section by section.\n\nThe piece:\n{{outline}}\n\nStyle: {{style}}\n\n{{capsules}}',
  },
  {
    id: 'shorter', name: 'Shorter', help: 'The same text, about half as long.', scope: ['block', 'topic', 'piece'], answers: 'text',
    body: 'Make the text of each capsule about half as long, keeping its point, its facts and its quotes. Leave out a capsule that has no text.\n\n{{capsules}}',
  },
  {
    id: 'tone', name: 'Change of tone', help: "Rewrite in the project's style.", scope: ['block', 'topic', 'piece'], answers: 'text',
    body: 'Rewrite the text of each capsule in this style: {{style}}. Keep the facts, the quotes and the order of ideas. Leave out a capsule that has no text.\n\n{{capsules}}',
  },
  {
    id: 'check-sources', name: 'Check the sources', help: 'Find claims a source does not back, as notes to check.', scope: ['block', 'topic', 'piece'], answers: 'check',
    body: 'Read the text of each capsule. Note every claim, figure or quote that its cited source does not obviously back, or that has no source. Leave out a capsule where all is backed.\n\nThe sources:\n{{sources}}\n\n{{capsules}}',
  },
  {
    id: 'outline', name: 'Outline', help: 'Ask the chat for sections and capsules, as changes to accept.', scope: ['piece'], answers: 'chat',
    body: 'Propose an outline for this piece: the sections it needs, in order, and for each the capsules to write or find, based on the material on the board. Propose them as changes to the board. Aim at {{length}}. Style: {{style}}.',
  },
];

/** A custom prompt that cannot be stored; the message is for the person. */
export class PromptError extends Error {}

export type PromptInput = { name: string; body: string; scope: PromptScope[]; answers: PromptAnswer };

/** Checks a custom prompt sent by a person. */
export function cleanPrompt(raw: unknown): PromptInput {
  if (typeof raw !== 'object' || raw === null) throw new PromptError('A prompt needs a name and a text.');
  const r = raw as Record<string, unknown>;
  const name = typeof r.name === 'string' ? r.name.replace(/\s+/g, ' ').trim() : '';
  if (!name) throw new PromptError('A prompt needs a name.');
  if (name.length > PROMPT_LIMITS.name) throw new PromptError(`A prompt's name is at most ${PROMPT_LIMITS.name} characters.`);
  const body = typeof r.body === 'string' ? r.body.replace(/\r\n/g, '\n').trim() : '';
  if (!body) throw new PromptError('A prompt needs a text: what to ask the AI.');
  if (body.length > PROMPT_LIMITS.body) throw new PromptError(`A prompt is at most ${PROMPT_LIMITS.body} characters.`);
  const scopes = Array.isArray(r.scope) ? r.scope : [];
  const scope = PROMPT_SCOPES.map((s) => s.id).filter((s) => scopes.includes(s));
  if (!scope.length) throw new PromptError('Say where the prompt runs: on a block, a section or the whole piece.');
  if (!PROMPT_ANSWERS.some((a) => a.id === r.answers)) throw new PromptError('Say what the prompt answers: text, notes to check, or a message to the chat.');
  return { name, body, scope, answers: r.answers as PromptAnswer };
}

/** What a prompt runs on: one capsule, or a section's capsules. */
export type PromptTarget = { kind: 'block'; capsuleId: string } | { kind: 'topic'; topicId: string } | { kind: 'piece' };

const KIND_LABEL: Record<string, string> = Object.fromEntries(KINDS.map((k) => [k.id, k.label]));
/** The piece's language, named for the AI (lot 6). */
const LANGUAGE_NAME: Record<string, string> = { en: 'English', fr: 'French', de: 'German', es: 'Spanish', it: 'Italian', nl: 'Dutch', pt: 'Portuguese' };
const oneLine = (s: string) => s.replace(/\s+/g, ' ').trim();

/** The capsules a target covers, in board order. A piece covers every section (not Unsorted). */
export function targetCapsules(board: Board, target: PromptTarget): Capsule[] {
  if (target.kind === 'block') return board.capsules.filter((c) => c.id === target.capsuleId);
  const inPiece = (c: Capsule) => (target.kind === 'topic' ? c.topic === target.topicId : c.topic !== INBOX);
  const order = new Map(board.topics.map((t, i) => [t.id, i]));
  return board.capsules.filter(inPiece).sort((a, b) => (order.get(a.topic) ?? 0) - (order.get(b.topic) ?? 0) || byOrder(a, b));
}

/** The values of the variables, for a target. `sources` holds the library sources the board cites. */
export function promptVariables(board: Board, sources: ReadonlyMap<string, CiteSource>, target: PromptTarget): Record<string, string> {
  const writing = writingOf(board);
  const capsules = targetCapsules(board, target);
  const topicId = target.kind === 'topic' ? target.topicId : target.kind === 'block' ? capsules[0]?.topic : undefined;
  const topic = board.topics.find((t) => t.id === topicId);
  const piece = assemblePiece(board, sources, { all: true });

  const capsuleText = capsules.map((c) => {
    const src = c.sourceId ? sources.get(c.sourceId) : undefined;
    const lines = [`[${c.id}] ${oneLine(c.title)} (${KIND_LABEL[c.type] ?? c.type})`];
    if (c.detail) lines.push(`Material: ${c.detail.trim()}`);
    if (src) lines.push(`Cites: ${inlineText(parseInlineOnce(noteText(src, c.locator ?? '')))}`);
    else if (c.source) lines.push(`Cites: ${oneLine(c.source)}${c.locator ? `, ${c.locator}` : ''}`);
    if (c.chart) lines.push(`A ${c.chart.kind} chart${c.chart.title ? `: ${c.chart.title}` : ''}`);
    if (c.check) lines.push(`To check: ${oneLine(c.check)}`);
    lines.push(c.text ? `Written so far:\n${c.text}` : 'Not written yet.');
    return lines.join('\n');
  }).join('\n\n');

  const cited = [...new Set(capsules.map((c) => c.sourceId).filter((x): x is string => Boolean(x)))]
    .map((id) => sources.get(id)).filter((s): s is CiteSource => Boolean(s));
  const outline = piece.sections.map((s) => {
    const items = s.blocks.map((b) => `  - ${oneLine(b.capsule.title)}${b.words ? ` (${b.words} words written)` : ''}`);
    return [`${s.number ? `${s.number}. ` : ''}${s.topic.title}`, ...items].join('\n');
  }).join('\n');
  const preset = presetOf(writing.preset);

  return {
    topic: topic ? `${topic.title}${topic.blurb ? ` (${oneLine(topic.blurb)})` : ''}` : '',
    capsules: capsuleText ? `The capsules, each with its id:\n\n${capsuleText}` : 'No capsules.',
    sources: cited.length ? cited.map((s) => `- ${inlineText(parseInlineOnce(noteText(s)))}`).join('\n') : 'No library sources.',
    text: capsules.filter((c) => c.text).map((c) => `[${c.id}]\n${plainText(parseMarkdown(c.text!))}`).join('\n\n') || 'Nothing written yet.',
    outline: `${preset.label}.\n${outline || '(no sections yet)'}`,
    // A board that chose its language (every board made since lot 6) names it; older ones
    // leave the AI to follow the material, as before.
    style: board.writing?.language
      ? `${(writing.style || 'clear and plain').replace(/[.\s]+$/, '')}, in ${LANGUAGE_NAME[board.writing.language] ?? 'English'}`
      : writing.style || 'clear and plain, in the language of the material',
    length: writing.length ? `about ${writing.length} words for the whole piece (${piece.words} written so far)` : `no target (${piece.words} words written so far)`,
  };
}

// A note is Markdown (italic titles): an AI reads it better as plain words.
function parseInlineOnce(md: string) {
  const [first] = parseMarkdown(md);
  return first && first.t !== 'list' ? first.c : [];
}

/** The prompt with its variables filled. An unknown variable is left as written. */
export function fillPrompt(body: string, vars: Readonly<Record<string, string>>): string {
  return body.replace(/\{\{\s*([a-z]+)\s*\}\}/g, (all, name: string) => (Object.hasOwn(vars, name) ? vars[name] : all));
}

/** Whether a prompt names a variable, so the caller knows to add it when it does not. */
export const usesVariable = (body: string, name: string) => new RegExp(`\\{\\{\\s*${name}\\s*\\}\\}`).test(body);
