// The import format (lot 2): what a chatbot is asked to answer with, what a library export
// holds, and how paperclip reads both into a draft that the preview shows. Reading is
// forgiving: code fences and text around the JSON are skipped, common field names from other
// tools are understood, and each problem names its item and field. The format is published
// for people in docs/import-format.md: change both together, and bump FORMAT_VERSION only for
// a change that old readers would misread.

import { KINDS, KIND_IDS, LIMITS, type KindId } from './model.ts';
import {
  SOURCE_LIMITS, completeSource, sourceTitle,
  type SourceFields, type SourceFile,
} from './sources.ts';

export const IMPORT_FORMAT = 'paperclip-import';
export const LIBRARY_FORMAT = 'paperclip-library';
export const FORMAT_VERSION = 1;

/** Written into imported items when the person keeps "mark as to check" on. */
export const IMPORT_CHECK_SOURCE = 'Imported: check that this source exists and that its details are right.';
export const IMPORT_CHECK_CAPSULE = 'Imported: check this against its source.';

/** The file cannot be read at all. Problems with single items are warnings instead. */
export class ImportError extends Error {
  readonly userFacing = true;
}

export type DraftSource = {
  /** The file's own id for the source, used by capsules to point at it. */
  key: string;
  fields: SourceFields;
  /** A library export lists its documents, but their content is not in the file. */
  file: SourceFile | null;
  warnings: string[];
};
export type DraftTopic = { key: string; title: string; blurb: string };
export type DraftCapsule = {
  key: string;
  title: string;
  type: KindId;
  detail: string;
  locator: string;
  /** Key of a DraftSource, or null. */
  source: string | null;
  /** Key of a DraftTopic, or null for the topic picked in the preview. */
  topic: string | null;
  warnings: string[];
};
export type ImportDraft = {
  /** A chatbot's answer (marked "to check" by default) or a paperclip library export. */
  origin: 'conversation' | 'library';
  title: string;
  sources: DraftSource[];
  topics: DraftTopic[];
  capsules: DraftCapsule[];
  warnings: string[];
};

/** What the preview sends to POST /api/import once the person has made their choices. */
export type ImportTarget =
  | { kind: 'library' }
  | { kind: 'project'; projectId: string; topicId: string }
  | { kind: 'new-project'; title: string };

export type ImportRequest = {
  target: ImportTarget;
  markToCheck: boolean;
  /** `use` is the id of a source already in the library: the import points to it instead. */
  sources: { key: string; use?: string | null; fields: Partial<SourceFields> }[];
  topics: { key: string; title: string; blurb?: string }[];
  capsules: { title: string; type: KindId; detail?: string; locator?: string; source?: string | null; topic?: string | null }[];
};

export type ImportResult = {
  sourcesAdded: number;
  sourcesReused: number;
  topicsAdded: number;
  capsulesAdded: number;
  projectId: string | null;
};

// ---- Finding the JSON in a pasted answer ---------------------------------------------------------

function tryParse(s: string): { ok: true; value: unknown } | { ok: false; error: string } {
  try {
    return { ok: true, value: JSON.parse(s) };
  } catch (e) {
    return { ok: false, error: (e as Error).message };
  }
}

/** Fixes the slips chatbots make most: trailing commas, curly quotes around keys and values. */
function repair(s: string): string {
  return s
    .replace(/[“”„‟]/g, '"')
    .replace(/,\s*([}\]])/g, '$1');
}

/** The JSON in a chatbot's answer: inside a code fence or between the outer braces. */
export function extractJson(text: string): unknown {
  const t = text.replace(/^﻿/, '').trim();
  if (!t) throw new ImportError('Paste the answer, or choose a file, first.');
  const candidates: string[] = [];
  for (const m of t.matchAll(/```[a-zA-Z0-9_-]*[ \t]*\r?\n([\s\S]*?)```/g)) candidates.push(m[1].trim());
  candidates.sort((a, b) => b.length - a.length);
  candidates.push(t);
  const firstObj = t.indexOf('{');
  const firstArr = t.indexOf('[');
  const start = firstObj < 0 ? firstArr : firstArr < 0 ? firstObj : Math.min(firstObj, firstArr);
  if (start >= 0) {
    const end = t.lastIndexOf(t[start] === '{' ? '}' : ']');
    if (end > start) candidates.push(t.slice(start, end + 1));
  }
  let firstError = '';
  for (const c of candidates) {
    const direct = tryParse(c);
    if (direct.ok) return direct.value;
    firstError ||= direct.error;
    const fixed = tryParse(repair(c));
    if (fixed.ok) return fixed.value;
  }
  throw new ImportError(`No readable JSON was found. ${firstError.replace(/^JSON\.parse: /, '')}`.trim());
}

// ---- Reading the format ---------------------------------------------------------------------

const isObj = (v: unknown): v is Record<string, unknown> => typeof v === 'object' && v !== null && !Array.isArray(v);
const str = (v: unknown): string => (typeof v === 'string' ? v.trim() : typeof v === 'number' ? String(v) : '');

/** The first present value among several names for the same field. */
function pick(o: Record<string, unknown>, names: string[]): unknown {
  for (const n of names) if (o[n] !== undefined && o[n] !== null && o[n] !== '') return o[n];
  return undefined;
}

const SOURCE_ALIASES: Record<keyof SourceFields, string[]> = {
  kind: ['kind', 'type', 'sourceKind', 'source_kind'],
  kindUnsure: ['kindUnsure'],
  title: ['title', 'name', 'headline'],
  authors: ['authors', 'author', 'creators', 'by'],
  year: ['year', 'date', 'published', 'publicationYear', 'publication_year'],
  publishedIn: [
    'publishedIn', 'published_in', 'container', 'containerTitle', 'container-title', 'container_title', 'journal',
    'newspaper', 'website', 'site', 'publication', 'periodical', 'magazine', 'book', 'bookTitle', 'book_title', 'outlet', 'venue',
  ],
  publisher: ['publisher', 'institution', 'organization', 'organisation'],
  doi: ['doi', 'DOI'],
  isbn: ['isbn', 'ISBN'],
  url: ['url', 'URL', 'link', 'href', 'website_url'],
  accessed: ['accessed', 'accessDate', 'access_date', 'accessedOn', 'accessed_on'],
  pages: ['pages', 'page'],
  tags: ['tags', 'keywords'],
  note: ['note', 'notes', 'annotation', 'why', 'relevance', 'summary', 'abstract', 'description'],
  check: ['check', 'toCheck', 'to_check'],
  visibility: ['visibility'],
};

/** CSL dates: { "date-parts": [[2019, 5]] }. */
function cslYear(v: unknown): unknown {
  if (isObj(v) && Array.isArray(v['date-parts']) && Array.isArray(v['date-parts'][0])) return v['date-parts'][0][0];
  return v;
}

function sourceInput(o: Record<string, unknown>): Record<string, unknown> {
  const input: Record<string, unknown> = {};
  for (const [field, names] of Object.entries(SOURCE_ALIASES)) {
    const v = pick(o, names);
    if (v !== undefined) input[field] = field === 'year' ? cslYear(v ?? o.issued) : v;
  }
  if (input.year === undefined && o.issued !== undefined) input.year = cslYear(o.issued);
  return input;
}

const CAPSULE_KIND_WORDS: Record<string, KindId> = {
  quotation: 'quote', citation: 'quote', fact: 'event', date: 'event', happening: 'event', photo: 'picture', image: 'picture',
  artwork: 'picture', illustration: 'picture', finding: 'study', research: 'study', paper: 'study', result: 'study',
  data: 'external', statistic: 'external', statistics: 'external', number: 'external', chart: 'external', graph: 'external',
  dataset: 'external', 'own analysis': 'analysis', argument: 'analysis', table: 'figure', 'own graph': 'figure',
  draft: 'text', paragraph: 'text', 'text to write': 'text', question: 'idea', note: 'idea', thought: 'idea',
};

export function readCapsuleKind(v: unknown): KindId | null {
  if (typeof v !== 'string') return null;
  const s = v.trim().toLowerCase();
  if (KIND_IDS.has(s)) return s as KindId;
  const byLabel = KINDS.find((k) => k.label.toLowerCase() === s);
  if (byLabel) return byLabel.id;
  return CAPSULE_KIND_WORDS[s] ?? CAPSULE_KIND_WORDS[s.replace(/s$/, '')] ?? null;
}

const short = (s: string, n = 40) => (s.length > n ? `${s.slice(0, n - 1)}…` : s);

/** Reads a chatbot's answer or a library export into a draft. Throws ImportError if nothing is usable. */
export function readImport(raw: unknown): ImportDraft {
  const warnings: string[] = [];
  let doc: Record<string, unknown>;
  if (Array.isArray(raw)) doc = { sources: raw };
  else if (isObj(raw)) doc = raw;
  else throw new ImportError('The JSON should be an object with "sources", "topics" or "capsules".');

  if (doc.format === 'paperclip-board') {
    throw new ImportError('This is a project export. Import it from the projects page, with Import, to get the whole project back.');
  }
  const origin = doc.format === LIBRARY_FORMAT ? 'library' : 'conversation';
  if (typeof doc.formatVersion === 'number' && doc.formatVersion > FORMAT_VERSION) {
    warnings.push(`This file was written for a newer version of the format (${doc.formatVersion}). Fields this version does not know are ignored.`);
  }

  const rawSources = pick(doc, ['sources', 'references', 'bibliography', 'library']);
  const rawTopics = pick(doc, ['topics', 'sections', 'outline']);
  const rawCapsules = pick(doc, ['capsules', 'items', 'material', 'notes', 'cards']);
  if (!Array.isArray(rawSources) && !Array.isArray(rawTopics) && !Array.isArray(rawCapsules)) {
    throw new ImportError('Nothing to import: the JSON has no "sources", "topics" or "capsules" list.');
  }

  // Sources
  const sources: DraftSource[] = [];
  const keys = new Set<string>();
  const uniqueKey = (wanted: string, prefix: string, n: number) => {
    let k = wanted || `${prefix}${n}`;
    while (keys.has(k)) k = `${k}-${n}`;
    keys.add(k);
    return k;
  };
  const addSource = (o: Record<string, unknown>, label: string, wantedKey: string): DraftSource => {
    const itemWarnings: string[] = [];
    const fields = completeSource(sourceInput(o), { lenient: true, warn: (m) => itemWarnings.push(m) });
    const name = sourceTitle(fields);
    if (!fields.title) itemWarnings.push(fields.url ? 'It has no title: its link stands in for one.' : 'It has no title.');
    const file = isObj(o.file) && typeof o.file.name === 'string'
      ? { name: str(o.file.name).slice(0, 200), mime: str(o.file.mime), size: Number(o.file.size) || 0 } : null;
    const d: DraftSource = {
      key: uniqueKey(wantedKey, 's', sources.length + 1),
      fields, file, warnings: itemWarnings.map((m) => `${label} (“${short(name)}”): ${m}`),
    };
    sources.push(d);
    return d;
  };
  if (rawSources !== undefined && !Array.isArray(rawSources)) warnings.push('"sources" is not a list, so it was skipped.');
  for (const [i, s] of (Array.isArray(rawSources) ? rawSources : []).entries()) {
    if (sources.length >= SOURCE_LIMITS.perImport) { warnings.push(`Only the first ${SOURCE_LIMITS.perImport} sources were read.`); break; }
    if (typeof s === 'string' && s.trim()) { addSource({ title: s }, `Source ${i + 1}`, ''); continue; }
    if (!isObj(s)) { warnings.push(`Source ${i + 1} is not an object, so it was skipped.`); continue; }
    addSource(s, `Source ${i + 1}`, str(s.id ?? s.key ?? s.ref));
  }

  // Topics
  const topics: DraftTopic[] = [];
  const topicKeys = new Set<string>();
  if (rawTopics !== undefined && !Array.isArray(rawTopics)) warnings.push('"topics" is not a list, so it was skipped.');
  for (const [i, t] of (Array.isArray(rawTopics) ? rawTopics : []).entries()) {
    if (topics.length >= LIMITS.topics - 1) { warnings.push(`Only the first ${LIMITS.topics - 1} topics were read.`); break; }
    const o = typeof t === 'string' ? { title: t } : isObj(t) ? t : null;
    const title = o ? str(pick(o, ['title', 'name', 'heading'])).slice(0, LIMITS.text.title) : '';
    if (!o || !title) { warnings.push(`Topic ${i + 1} has no title, so it was skipped.`); continue; }
    let key = str(o.id ?? o.key ?? o.ref) || `t${i + 1}`;
    while (topicKeys.has(key)) key = `${key}-${i + 1}`;
    topicKeys.add(key);
    topics.push({ key, title, blurb: str(pick(o, ['blurb', 'description', 'summary'])).slice(0, LIMITS.text.blurb) });
  }
  const topicFor = (v: unknown, label: string, itemWarnings: string[]): string | null => {
    const s = str(v);
    if (!s) return null;
    const hit = topics.find((t) => t.key === s) ?? topics.find((t) => t.title.toLowerCase() === s.toLowerCase());
    if (hit) return hit.key;
    if (topics.length >= LIMITS.topics - 1) { itemWarnings.push(`${label}: its topic “${short(s)}” was not kept.`); return null; }
    let key = `t${topics.length + 1}`;
    while (topicKeys.has(key)) key = `${key}-x`;
    topicKeys.add(key);
    topics.push({ key, title: s.slice(0, LIMITS.text.title), blurb: '' });
    return key;
  };

  // Capsules
  const capsules: DraftCapsule[] = [];
  if (rawCapsules !== undefined && !Array.isArray(rawCapsules)) warnings.push('"capsules" is not a list, so it was skipped.');
  for (const [i, c] of (Array.isArray(rawCapsules) ? rawCapsules : []).entries()) {
    if (capsules.length >= LIMITS.capsules) { warnings.push(`Only the first ${LIMITS.capsules} capsules were read.`); break; }
    if (!isObj(c)) { warnings.push(`Capsule ${i + 1} is not an object, so it was skipped.`); continue; }
    const itemWarnings: string[] = [];
    const detail = str(pick(c, ['detail', 'text', 'content', 'quote', 'summary', 'description', 'body']));
    let title = str(pick(c, ['title', 'name', 'headline']));
    if (!title && detail) title = detail.replace(/\s+/g, ' ').slice(0, 80);
    if (!title) { warnings.push(`Capsule ${i + 1} has no title and no text, so it was skipped.`); continue; }
    const label = `Capsule ${i + 1} (“${short(title)}”)`;
    if (title.length > LIMITS.text.title) { itemWarnings.push(`${label}: title cut to ${LIMITS.text.title} characters.`); title = title.slice(0, LIMITS.text.title); }
    const rawKind = pick(c, ['kind', 'type', 'category']);
    let type = readCapsuleKind(rawKind);
    if (!type) {
      if (rawKind !== undefined) itemWarnings.push(`${label}: unknown kind “${short(str(rawKind))}”, set to Idea.`);
      type = 'idea';
    }
    // The source: an id from "sources", a source written inline, or a name.
    let source: string | null = null;
    const rawSource = pick(c, ['source', 'sourceId', 'source_id', 'sourceRef', 'source_ref', 'ref']);
    if (isObj(rawSource)) {
      source = addSource(rawSource, `${label}, its source`, str(rawSource.id)).key;
    } else if (str(rawSource)) {
      const s = str(rawSource);
      const hit = sources.find((x) => x.key === s) ?? sources.find((x) => x.fields.title.toLowerCase() === s.toLowerCase());
      if (hit) source = hit.key;
      else {
        source = addSource({ title: s }, `${label}, its source`, '').key;
        itemWarnings.push(`${label}: its source “${short(s)}” is not in "sources", so a source was made from its name.`);
      }
    }
    const locator = str(pick(c, ['locator', 'page', 'pages', 'timestamp', 'location', 'at']));
    capsules.push({
      key: `c${i + 1}`, title, type,
      detail: detail.length > LIMITS.text.detail ? detail.slice(0, LIMITS.text.detail) : detail,
      locator: locator.slice(0, LIMITS.text.locator),
      source,
      topic: topicFor(pick(c, ['topic', 'topicId', 'topic_id', 'section']), label, itemWarnings),
      warnings: itemWarnings,
    });
  }

  if (!sources.length && !topics.length && !capsules.length) throw new ImportError('The lists in this JSON are empty: nothing to import.');
  const title = str(pick(doc, ['title', 'project', 'name'])).slice(0, 160);
  return { origin, title, sources, topics, capsules, warnings };
}

/** Pasted text (a chatbot's answer) or a file's content, read into a draft. */
export function readImportText(text: string): ImportDraft {
  return readImport(extractJson(text));
}

// ---- The library export ---------------------------------------------------------------------

/** One source as the format writes it: the fields, plus the id capsules use and the document's name. */
export function exportedSource(s: SourceFields & { id: string; file?: SourceFile | null; createdAt?: string }) {
  return {
    id: s.id, kind: s.kind, kindUnsure: s.kindUnsure, title: s.title, authors: s.authors, year: s.year,
    publishedIn: s.publishedIn, publisher: s.publisher, doi: s.doi, isbn: s.isbn, url: s.url, accessed: s.accessed,
    pages: s.pages, tags: s.tags, note: s.note, check: s.check, visibility: s.visibility,
    ...(s.file ? { file: s.file } : {}),
    ...(s.createdAt ? { createdAt: s.createdAt } : {}),
  };
}

export function libraryExport(sources: (SourceFields & { id: string; file?: SourceFile | null; createdAt?: string })[], exportedAt: string) {
  return { format: LIBRARY_FORMAT, formatVersion: FORMAT_VERSION, exportedAt, sources: sources.map(exportedSource) };
}

// ---- The prompts ------------------------------------------------------------------------------

export type PromptVariant = 'sources' | 'capsules' | 'project';

export const PROMPT_VARIANTS: { id: PromptVariant; label: string; help: string }[] = [
  { id: 'sources', label: 'Sources only', help: 'Every reference in the conversation, for your library.' },
  { id: 'capsules', label: 'Sources and capsules', help: 'The references, plus the quotes, facts and ideas found in them.' },
  { id: 'project', label: 'A whole project', help: 'Topics, capsules and sources: the plan of a piece, ready to work on.' },
];

const EXAMPLE_SOURCE = {
  id: 's1', kind: 'article', title: 'The title as published', authors: ['Last name, First name'], year: 2019,
  publishedIn: 'Journal, newspaper or website', publisher: '', doi: '', isbn: '', url: 'https://…', pages: '',
  note: 'Why it matters here, in one sentence.',
};

export function importPrompt(variant: PromptVariant): string {
  const what = variant === 'sources'
    ? 'every source we discussed or that you cited'
    : variant === 'capsules'
      ? 'every source we discussed or that you cited, and the material we found in them (quotes, facts, figures, events, ideas) as capsules'
      : 'the plan of the piece we worked on: its topics (sections) in reading order, the material for each topic as capsules, and the sources they come from';
  const example: Record<string, unknown> = { format: IMPORT_FORMAT, formatVersion: FORMAT_VERSION, sources: [EXAMPLE_SOURCE] };
  if (variant === 'project') example.topics = [{ id: 't1', title: 'The hook', blurb: 'What this section does.' }];
  if (variant !== 'sources') {
    example.capsules = [{
      title: 'Short and specific', kind: 'quote', detail: '“The exact words.”', source: 's1', locator: 'p. 12',
      ...(variant === 'project' ? { topic: 't1' } : {}),
    }];
  }
  const rules = [
    'Only include sources that actually appear in this conversation: ones I shared, or ones you cited. Do not add references from memory.',
    'Never invent a DOI, ISBN, link, page number or year. When you are not sure of a field, leave it as "" (or null for "year").',
    `"kind" of a source is one of: article (scholarly), news, book, chapter, report, statistics, web, video, audio, interview, official (law, ruling, standard), social, image, thesis, other.`,
    '"authors" lists one person or organisation per entry. "publishedIn" is the journal, newspaper or website, or the book a chapter is in.',
  ];
  if (variant !== 'sources') {
    rules.push(
      'A capsule is one piece of material for the writing: a quote, a fact, a figure, an event or an idea. Keep each one short and specific.',
      '"kind" of a capsule is one of: event, quote, picture, study (a finding by others), external (a graph or data by others), analysis (our own analysis), figure (our own graph or table), text (something to write), idea (an idea or a question).',
      '"source" is the "id" of the source the capsule comes from, or "" if none. "locator" says where in that source: a page, a section, a timestamp.',
      'Put the exact words of a quote in "detail", between quotation marks.',
    );
  }
  if (variant === 'project') rules.push('"topic" on a capsule is the "id" of its topic. Every capsule belongs to one topic.');
  rules.push('Write titles, details and notes in the language of our conversation.');
  return [
    `I keep my research in an app called paperclip. Go back over this whole conversation and export ${what}, as JSON in paperclip's import format (version ${FORMAT_VERSION}).`,
    '',
    'Answer with one JSON object inside a single ```json code block, and nothing else. This is the shape:',
    '',
    '```json',
    JSON.stringify(example, null, 2),
    '```',
    '',
    'Rules:',
    ...rules.map((r) => `- ${r}`),
  ].join('\n');
}
