// Writing (lot 4): a project's writing settings, the presets that set them, citations in
// three styles, and the piece itself, assembled from the board: its topics as sections and
// its capsules as blocks, in board order. The editor, the exports and the AI all read the
// piece from here, so they agree on what is in it, in what order, and how it is cited.

import { countWords, escapeMarkdown, inlineMarkdown, inlineText, parseMarkdown, plainText, resolveXrefs, xrefsIn, type Inline, type MdBlock } from './markdown.ts';
import { cleanLayoutPatch, LayoutError, layoutOf, type LayoutPatch } from './layout.ts';
import { INBOX, byOrder, type Board, type Capsule, type Topic } from './model.ts';
import { authorLine, cleanDoi, sourceHref, sourceTitle, type SourceFields } from './sources.ts';

// ---- Settings and presets -----------------------------------------------------------------

export const CITATION_STYLES = [
  { id: 'notes', label: 'Notes', help: 'A numbered note for each citation, at the foot of the page.' },
  { id: 'author-date', label: 'Author and year', help: '(Arendt 1958, p. 12) in the text, and a list of references.' },
  { id: 'numbered', label: 'Numbered', help: '[3] in the text, and a numbered list of references.' },
] as const;
export type CitationStyle = (typeof CITATION_STYLES)[number]['id'];

export type ExportFormat = 'docx' | 'md' | 'pdf';

/** How a preset lays the piece out when it is exported. */
export type ExportMode = {
  /** The formats offered, the usual one first. */
  formats: ExportFormat[];
  /** Sections numbered 1, 2, 3. */
  numbered: boolean;
  /** A list of the sources cited, after the text. */
  bibliography: boolean;
  /** An annex of sources: each one in full, with the sections that cite it. */
  annex: boolean;
  /** A script to read out: each section a segment with its timing, quotes marked, then show notes. */
  script: boolean;
};

const mode = (over: Partial<ExportMode>): ExportMode => ({
  formats: ['docx', 'pdf', 'md'], numbered: false, bibliography: true, annex: false, script: false, ...over,
});

/** Spoken words a minute, for a script's timings. */
export const WORDS_PER_MINUTE = 150;

export const PRESETS = [
  {
    id: 'blank', label: 'Blank', help: 'No topics yet. Exports as an article.',
    topics: [], citations: 'notes', export: mode({}),
  },
  {
    id: 'article', label: 'Article or essay', help: 'Notes at the foot of the page. Word or Markdown.',
    topics: [
      { id: 'hook', title: 'The hook', blurb: 'The opening: a scene, a quote, a number.' },
      { id: 'context', title: 'Context', blurb: 'What the reader needs to know first.' },
      { id: 'method', title: 'Data and method', blurb: 'Where the evidence comes from.' },
      { id: 'findings', title: 'Findings', blurb: '' },
      { id: 'counter', title: 'Counter-arguments', blurb: 'The best case against the argument.' },
      { id: 'conclusion', title: 'What remains', blurb: '' },
    ],
    citations: 'notes', export: mode({ formats: ['docx', 'md', 'pdf'], bibliography: false }),
  },
  {
    id: 'investigation', label: 'Investigation', help: 'Long form, with an annex of every source and where it is used.',
    topics: [
      { id: 'summary', title: 'In short', blurb: 'What was found, in a few lines.' },
      { id: 'question', title: 'The question', blurb: 'What was looked into, and why it matters.' },
      { id: 'found', title: 'What we found', blurb: '' },
      { id: 'how', title: 'How we know', blurb: 'Documents, data, interviews: the evidence and its limits.' },
      { id: 'responses', title: 'Responses', blurb: 'What the people and organisations named said.' },
      { id: 'next', title: 'What happens next', blurb: '' },
    ],
    citations: 'notes', export: mode({ bibliography: false, annex: true }),
  },
  {
    id: 'thesis', label: 'Thesis chapter', help: 'Numbered sections, author and year in the text, a bibliography.',
    topics: [
      { id: 'introduction', title: 'Introduction', blurb: 'The question, and the plan of the chapter.' },
      { id: 'literature', title: 'Literature review', blurb: 'What is known, and the gap.' },
      { id: 'method', title: 'Method', blurb: '' },
      { id: 'results', title: 'Results', blurb: '' },
      { id: 'discussion', title: 'Discussion', blurb: 'What the results mean, and their limits.' },
      { id: 'conclusion', title: 'Conclusion', blurb: '' },
    ],
    citations: 'author-date', export: mode({ numbered: true }),
  },
  {
    id: 'podcast', label: 'Podcast episode', help: 'A script with segments, timings and quotes to read out, then show notes with links.',
    topics: [
      { id: 'cold-open', title: 'Cold open', blurb: 'The first thirty seconds.' },
      { id: 'intro', title: 'Introduction', blurb: 'Who we are, and what this episode is about.' },
      { id: 'segment-1', title: 'First segment', blurb: '' },
      { id: 'segment-2', title: 'Second segment', blurb: '' },
      { id: 'wrap-up', title: 'Wrap-up', blurb: 'What to remember, and what comes next.' },
    ],
    citations: 'numbered', export: mode({ formats: ['docx', 'md', 'pdf'], bibliography: false, script: true }),
  },
  {
    id: 'grant', label: 'Grant proposal', help: 'The sections funders usually ask for, numbered.',
    topics: [
      { id: 'summary', title: 'Summary', blurb: 'The project in one paragraph.' },
      { id: 'objectives', title: 'Objectives', blurb: '' },
      { id: 'background', title: 'Background', blurb: 'The state of the art, and why now.' },
      { id: 'methodology', title: 'Methodology', blurb: '' },
      { id: 'work-plan', title: 'Work plan', blurb: 'Tasks, people and milestones.' },
      { id: 'budget', title: 'Budget justification', blurb: '' },
      { id: 'impact', title: 'Impact', blurb: 'Who benefits, and how it will be shared.' },
    ],
    citations: 'numbered', export: mode({ numbered: true }),
  },
] as const satisfies readonly {
  id: string; label: string; help: string; topics: readonly { id: string; title: string; blurb: string }[]; citations: CitationStyle; export: ExportMode;
}[];

export type PresetId = (typeof PRESETS)[number]['id'];
export type Preset = (typeof PRESETS)[number];
const PRESET_IDS: ReadonlySet<string> = new Set(PRESETS.map((p) => p.id));

export const presetOf = (id: string | undefined): Preset => PRESETS.find((p) => p.id === id) ?? PRESETS[0];

/** The presets' topics in French, by their English words (lot 6). */
const TOPICS_FR: Readonly<Record<string, string>> = {
  'The hook': 'L’accroche', 'The opening: a scene, a quote, a number.': 'L’ouverture\u00a0: une scène, une citation, un chiffre.',
  'Context': 'Contexte', 'What the reader needs to know first.': 'Ce que le lecteur doit savoir d’abord.',
  'Data and method': 'Données et méthode', 'Where the evidence comes from.': 'D’où viennent les preuves.',
  'Findings': 'Constats', 'Counter-arguments': 'Contre-arguments', 'The best case against the argument.': 'Le meilleur argument contre la thèse.',
  'What remains': 'Ce qui reste', 'In short': 'En bref', 'What was found, in a few lines.': 'Ce qui a été trouvé, en quelques lignes.',
  'The question': 'La question', 'What was looked into, and why it matters.': 'Ce qui a été examiné, et pourquoi c’est important.',
  'What we found': 'Ce que nous avons trouvé', 'How we know': 'Comment nous le savons',
  'Documents, data, interviews: the evidence and its limits.': 'Documents, données, entretiens\u00a0: les preuves et leurs limites.',
  'Responses': 'Réponses', 'What the people and organisations named said.': 'Ce qu’ont répondu les personnes et organisations citées.',
  'What happens next': 'La suite', 'Introduction': 'Introduction', 'The question, and the plan of the chapter.': 'La question, et le plan du chapitre.',
  'Literature review': 'État de l’art', 'What is known, and the gap.': 'Ce que l’on sait, et ce qui manque.',
  'Method': 'Méthode', 'Results': 'Résultats', 'Discussion': 'Discussion', 'What the results mean, and their limits.': 'Ce que signifient les résultats, et leurs limites.',
  'Conclusion': 'Conclusion', 'Cold open': 'Ouverture', 'The first thirty seconds.': 'Les trente premières secondes.',
  'Who we are, and what this episode is about.': 'Qui nous sommes, et de quoi parle cet épisode.',
  'First segment': 'Première partie', 'Second segment': 'Deuxième partie', 'Wrap-up': 'Conclusion de l’épisode',
  'What to remember, and what comes next.': 'Ce qu’il faut retenir, et la suite.',
  'Summary': 'Résumé', 'The project in one paragraph.': 'Le projet en un paragraphe.', 'Objectives': 'Objectifs',
  'Background': 'Contexte et état de l’art', 'The state of the art, and why now.': 'L’état de l’art, et pourquoi maintenant.',
  'Methodology': 'Méthodologie', 'Work plan': 'Plan de travail', 'Tasks, people and milestones.': 'Tâches, personnes et étapes.',
  'Budget justification': 'Justification du budget', 'Impact': 'Impact', 'Who benefits, and how it will be shared.': 'Qui en profite, et comment ce sera partagé.',
};

/**
 * A preset's starting topics, in the piece's language: French ones in French (lot 6), any
 * other in English. They are the user's own once the project exists.
 */
export function presetTopics(preset: string | undefined, language?: string): { id: string; title: string; blurb: string }[] {
  const fr = language === 'fr';
  const say = (s: string) => (fr && s ? TOPICS_FR[s] ?? s : s);
  return presetOf(preset).topics.map((t) => ({ id: t.id, title: say(t.title), blurb: say(t.blurb) }));
}

/**
 * The languages a piece is written in (lot 6), the same as charts' numbers and dates. The
 * published page writes its own words in English or French, and in English otherwise.
 */
export const PIECE_LANGS = [
  { id: 'en', label: 'English' }, { id: 'fr', label: 'Français' }, { id: 'de', label: 'Deutsch' },
  { id: 'es', label: 'Español' }, { id: 'it', label: 'Italiano' }, { id: 'nl', label: 'Nederlands' },
  { id: 'pt', label: 'Português' },
] as const;
export type PieceLang = (typeof PIECE_LANGS)[number]['id'];
const PIECE_LANG_IDS: ReadonlySet<string> = new Set(PIECE_LANGS.map((l) => l.id));
export const isPieceLang = (v: unknown): v is PieceLang => typeof v === 'string' && PIECE_LANG_IDS.has(v);

/** A project's writing settings, kept in its board so they sync and travel in an export. */
export type Writing = {
  preset: PresetId;
  citations: CitationStyle;
  /** Voice, audience, house rules: a few lines fed to every prompt. */
  style: string;
  /** The length aimed at, in words, or null. */
  length: number | null;
  /** The piece's language (lot 6). Boards from before lot 6 read as English. */
  language: PieceLang;
  /**
   * The document's styles and page (lot 26), only where they differ from the preset's sheet
   * (`layoutOf` in layout.ts gives the whole sheet). Absent on boards that changed none,
   * which includes every board from before lot 26.
   */
  layout?: LayoutPatch;
  /**
   * The front matter (lot 36): shown under the title, on the title page when there is one.
   * The abstract is Markdown. Absent when unset, which includes every board from before lot 36.
   */
  subtitle?: string;
  /**
   * Lot 37: the authors in order, each with an optional affiliation. A board from lot 36 may
   * keep them as one line of text: `authorsOf` reads both.
   */
  authors?: Author[] | string;
  abstract?: string;
};

/** An author of the piece (lot 37): a name as it should read, and where they work or study. */
export type Author = { name: string; affiliation?: string };

/** The writing settings that are front matter (lot 36), each absent when unset. */
export const FRONT_KEYS = ['subtitle', 'authors', 'abstract'] as const;

export const WRITING_LIMITS = { style: 2000, length: 200_000, subtitle: 300, authors: 300, abstract: 5000, authorCount: 30, author: 160, affiliation: 300 } as const;

/** The authors of a board's settings, as a list (lot 37): a lot 36 line of text is one author. */
export function authorsOf(w: Pick<Writing, 'authors'>): Author[] {
  if (!w.authors) return [];
  if (typeof w.authors === 'string') return [{ name: w.authors }];
  return w.authors;
}

/** The authors as one line: "Ada Lovelace and Charles Babbage", "A, B and C". */
export const authorNames = (authors: readonly Author[], and = 'and'): string => {
  const names = authors.map((a) => a.name);
  return names.length < 2 ? (names[0] ?? '') : `${names.slice(0, -1).join(', ')} ${and} ${names.at(-1)}`;
};

/**
 * The byline (lot 37): each author with the marks of their affiliation, and the affiliations
 * once each in order of first mention. With one affiliation or none there are no marks.
 */
export type Byline = { names: { name: string; mark: string }[]; affiliations: { mark: string; text: string }[] };
export function bylineOf(authors: readonly Author[]): Byline {
  const places: string[] = [];
  for (const a of authors) if (a.affiliation && !places.includes(a.affiliation)) places.push(a.affiliation);
  const marked = places.length > 1;
  return {
    names: authors.map((a) => ({ name: a.name, mark: marked && a.affiliation ? String(places.indexOf(a.affiliation) + 1) : '' })),
    affiliations: places.map((text, i) => ({ mark: marked ? String(i + 1) : '', text })),
  };
}

const SUPERSCRIPT = '⁰¹²³⁴⁵⁶⁷⁸⁹';
/** "12" as "¹²", for a byline written as plain text (Markdown, a link preview). */
export const superscript = (n: string): string => [...n].map((c) => SUPERSCRIPT[Number(c)] ?? c).join('');

/** The byline as plain lines: the names with their marks, then each affiliation (lot 37). */
export function bylineLines(authors: readonly Author[], and: string): string[] {
  const b = bylineOf(authors);
  if (!b.names.length) return [];
  const names = b.names.map((n) => `${n.name}${superscript(n.mark)}`);
  const line = names.length < 2 ? names[0] : `${names.slice(0, -1).join(', ')} ${and} ${names.at(-1)}`;
  return [line, ...b.affiliations.map((a) => `${a.mark ? `${superscript(a.mark)} ` : ''}${a.text}`)];
}

/**
 * Authors as a change gives them (lot 37): a list of {name, affiliation} or of names, or text
 * with one author per line or separated by ";" (lot 36 gave one line; it stays one author).
 */
function cleanAuthors(raw: unknown): Author[] {
  const one = (s: unknown, what: string, max: number): string => {
    if (s != null && typeof s !== 'string') throw new WritingError(`An author's ${what} must be text.`);
    const v = String(s ?? '').replace(/\s+/g, ' ').trim();
    if (v.length > max) throw new WritingError(`An author's ${what} is at most ${max} characters.`);
    return v;
  };
  let list: unknown[];
  if (raw == null) list = [];
  else if (typeof raw === 'string') list = raw.split(/\r?\n|;/);
  else if (Array.isArray(raw)) list = raw;
  else throw new WritingError('The authors are a list, like [{"name": "Ada Lovelace", "affiliation": "University of London"}].');
  const out: Author[] = [];
  for (const x of list) {
    const r = typeof x === 'object' && x !== null && !Array.isArray(x) ? x as Record<string, unknown> : { name: x };
    for (const k of Object.keys(r)) if (k !== 'name' && k !== 'affiliation') throw new WritingError(`An author has a name and an affiliation, not "${k}".`);
    const name = one(r.name, 'name', WRITING_LIMITS.author);
    const affiliation = one(r.affiliation, 'affiliation', WRITING_LIMITS.affiliation);
    if (!name) { if (affiliation) throw new WritingError('An author with an affiliation needs a name.'); continue; }
    out.push(affiliation ? { name, affiliation } : { name });
  }
  if (out.length > WRITING_LIMITS.authorCount) throw new WritingError(`At most ${WRITING_LIMITS.authorCount} authors.`);
  return out;
}

export function defaultWriting(preset?: string, language?: string): Writing {
  const p = presetOf(preset);
  return { preset: p.id, citations: p.citations, style: '', length: null, language: isPieceLang(language) ? language : 'en' };
}

/** The settings of a board; boards from before lot 4 have none and get the defaults. */
export const writingOf = (board: Pick<Board, 'writing'>): Writing => ({ ...defaultWriting(), ...board.writing });

/** A change to the settings that cannot be stored; the message is for the person. */
export class WritingError extends Error {}

/** Checks a change to the writing settings and returns only the fields it sets. */
export function cleanWriting(raw: unknown): Partial<Writing> {
  if (typeof raw !== 'object' || raw === null || Array.isArray(raw)) throw new WritingError('The writing settings must be an object.');
  const r = raw as Record<string, unknown>;
  const out: Partial<Writing> = {};
  if ('preset' in r) {
    if (typeof r.preset !== 'string' || !PRESET_IDS.has(r.preset)) throw new WritingError(`Unknown preset "${String(r.preset)}".`);
    out.preset = r.preset as PresetId;
  }
  if ('citations' in r) {
    if (!CITATION_STYLES.some((c) => c.id === r.citations)) throw new WritingError('A citation style is notes, author-date or numbered.');
    out.citations = r.citations as CitationStyle;
  }
  if ('style' in r) {
    if (r.style != null && typeof r.style !== 'string') throw new WritingError('The style notes must be text.');
    const style = (r.style ?? '').replace(/\r\n/g, '\n').trim();
    if (style.length > WRITING_LIMITS.style) throw new WritingError(`The style notes are at most ${WRITING_LIMITS.style} characters.`);
    out.style = style;
  }
  if ('length' in r) {
    const n = r.length == null || r.length === '' ? null : Number(r.length);
    if (n != null && (!Number.isInteger(n) || n < 1 || n > WRITING_LIMITS.length)) throw new WritingError(`A target length is a whole number of words, up to ${WRITING_LIMITS.length}.`);
    out.length = n;
  }
  if ('language' in r) {
    if (!isPieceLang(r.language)) throw new WritingError(`Unknown language "${String(r.language)}".`);
    out.language = r.language;
  }
  // Lot 36: the front matter. An empty one is unset.
  for (const k of FRONT_KEYS) {
    if (!(k in r)) continue;
    if (k === 'authors') { out.authors = cleanAuthors(r.authors); continue; }
    if (r[k] != null && typeof r[k] !== 'string') throw new WritingError(`The ${k} must be text.`);
    const v = String(r[k] ?? '').replace(/\r\n/g, '\n').trim();
    const one = k === 'abstract' ? v : v.replace(/\s+/g, ' ');
    if (one.length > WRITING_LIMITS[k]) throw new WritingError(`The ${k} is at most ${WRITING_LIMITS[k]} characters.`);
    out[k] = one;
  }
  // Lot 26: a change to the layout, merged into what the board stores (ops.ts).
  if ('layout' in r) {
    try {
      out.layout = cleanLayoutPatch(r.layout);
    } catch (e) {
      if (e instanceof LayoutError) throw new WritingError(e.message);
      throw e;
    }
  }
  return out;
}

// ---- Citations ----------------------------------------------------------------------------

export type CiteSource = Pick<SourceFields, 'kind' | 'title' | 'authors' | 'year' | 'publishedIn' | 'publisher' | 'doi' | 'url' | 'pages' | 'accessed'> & { id: string };

/** Kinds whose title is a part of something else (a journal, a site), set in quotes. */
const PART_KINDS: ReadonlySet<string> = new Set(['article', 'news', 'chapter', 'web', 'social', 'video', 'audio', 'interview']);

const md = escapeMarkdown;
const end = (s: string) => (/[.!?]$/.test(s) ? s : `${s}.`);

/** "Hannah Arendt", "Arendt and Shklar", "Arendt et al.": as written, cut past three. */
function authorsAsWritten(authors: readonly string[]): string {
  if (!authors.length) return '';
  if (authors.length > 3) return `${authors[0]} et al.`;
  if (authors.length === 1) return authors[0];
  return `${authors.slice(0, -1).join(', ')} and ${authors.at(-1)}`;
}

/** The title as a reference sets it: a part in quotes, a whole work in italics. */
function titlePart(s: CiteSource, comma = false): string {
  const t = sourceTitle(s);
  if (!PART_KINDS.has(s.kind)) return `*${md(t)}*${comma ? ',' : ''}`;
  return `“${md(t)}${comma ? ',' : ''}”`;
}

function link(s: CiteSource): string {
  const doi = cleanDoi(s.doi || '');
  if (doi) return `https://doi.org/${doi}`;
  return sourceHref(s) ?? '';
}

/** A note at the foot of the page: Hannah Arendt, *The Human Condition*, University of Chicago Press, 1958, p. 12. */
export function noteText(s: CiteSource, locator = '', opts: { link?: boolean } = {}): string {
  const who = authorsAsWritten(s.authors);
  const where = PART_KINDS.has(s.kind) ? (s.publishedIn ? `*${md(s.publishedIn)}*` : '') : md(s.publisher || s.publishedIn);
  const when = s.year == null ? '' : String(s.year);
  const pub = [where, when].filter(Boolean).join(', ');
  const parts = [who ? md(who) : '', titlePart(s), pub, md(locator)].filter(Boolean);
  // A figure's source line leaves the link out (lot 36): it is in the notes and references.
  const url = opts.link === false ? '' : link(s);
  return end(parts.join(', ')) + (url ? ` ${url}` : '');
}

/** An entry in the list of references, in the chosen style. */
export function referenceEntry(s: CiteSource, style: CitationStyle): string {
  const who = md(authorsAsWritten(s.authors));
  const year = s.year == null ? 'n.d.' : String(s.year);
  const container = PART_KINDS.has(s.kind) ? (s.publishedIn ? `*${md(s.publishedIn)}*` : '') : '';
  const publisher = md(PART_KINDS.has(s.kind) ? s.publisher : s.publisher || s.publishedIn);
  const pages = s.pages ? `pp. ${md(s.pages)}` : '';
  const url = link(s);
  const accessed = !cleanDoi(s.doi || '') && url && s.accessed ? ` (accessed ${s.accessed})` : '';
  const tail = [container, pages].filter(Boolean).join(', ');
  if (style === 'author-date') {
    return [who ? `${who} (${year}).` : `${titlePart(s)} (${year}).`, who ? end(titlePart(s)) : '', tail ? end(tail) : '', publisher ? end(publisher) : '', url ? `${url}${accessed}` : '']
      .filter(Boolean).join(' ');
  }
  return [who ? end(who) : '', end(titlePart(s)), tail ? end(tail) : '', publisher || s.year != null ? end([publisher, s.year == null ? '' : year].filter(Boolean).join(', ')) : '', url ? `${url}${accessed}` : '']
    .filter(Boolean).join(' ');
}

/** A family name: "Arendt, Hannah" and "Hannah Arendt" give Arendt. */
const familyName = (a: string) => (a.includes(',') ? a.split(',')[0].trim() : a.trim().split(/\s+/).at(-1) ?? a);

/** The authors by family name: "Arendt", "Piketty and Zucman", "Ostrom et al.". */
const familyNames = (authors: readonly string[]) => (authors.length === 1 ? familyName(authors[0]) : authorLine([...authors]));

/** "Arendt 1958", the name and year an author-and-year citation shows: family names only. */
function nameYear(s: CiteSource): string {
  const who = familyNames(s.authors) || sourceTitle(s).split(/\s+/).slice(0, 4).join(' ');
  return `${md(who)} ${s.year ?? 'n.d.'}`;
}

/**
 * A note's short form, for a source already cited in full in an earlier note (lot 36):
 * Yalom, *Existential Psychotherapy*, p. 12. The title is cut at its colon and to four words.
 */
export function shortNoteText(s: CiteSource, locator = ''): string {
  const who = familyNames(s.authors);
  const full = sourceTitle(s);
  const main = full.split(/[:.?!]\s/)[0].trim() || full;
  const words = main.split(/\s+/);
  const short = words.length > 4 ? `${words.slice(0, 4).join(' ')}…` : main;
  const title = PART_KINDS.has(s.kind) ? `“${md(short)}”` : `*${md(short)}*`;
  return end([who ? md(who) : '', title, md(locator)].filter(Boolean).join(', '));
}

/** A key that sorts references by author, then year, the same way everywhere (no locale). */
const sortKey = (s: CiteSource) => `${(familyNames(s.authors) || sourceTitle(s)).normalize('NFD').replace(/\p{M}/gu, '').toLowerCase()}\u0000${s.year ?? 9999}\u0000${s.id}`;

// ---- The piece ----------------------------------------------------------------------------

export type PieceBlock = {
  capsule: Capsule;
  /** The written text, parsed. Empty for a capsule with no text yet. */
  blocks: MdBlock[];
  words: number;
  /** The capsule's picture or chart, shown before its text. */
  figure: null | { kind: 'image' | 'chart'; caption: string };
  /**
   * How the block cites its capsule's source, after its last words: a note number (notes),
   * "(Arendt 1958, p. 12)" (author and year) or "[3, p. 12]" (numbered). Markdown.
   */
  cite: null | { note: number } | { mark: string };
  /** A quote to read out, in a script. */
  readOut: boolean;
};

export type PieceSection = {
  topic: Topic;
  /** "1", "2"... when the preset numbers its sections, else "". A hidden heading has none (lot 36). */
  number: string;
  /** Its title in the piece (lot 36): the topic's `heading`, else its name. */
  title: string;
  /** No heading, number or line in the contents (lot 36): its text runs on from the section before. */
  hidden: boolean;
  /** It starts a new page (lot 36), set on the topic itself. */
  newPage: boolean;
  /**
   * What a {sec:} reference to it reads (lot 36): "Section 2" when the preset numbers its
   * sections, else its title in quotes; '' for a section that is hidden or not printed.
   */
  ref: string;
  blocks: PieceBlock[];
  words: number;
  /** In a script, the minutes this segment takes to read. */
  minutes: number;
};

export type Piece = {
  writing: Writing;
  mode: ExportMode;
  sections: PieceSection[];
  /**
   * Notes at the foot of the page, in the order of the piece, Markdown: the author's own
   * (^[…], lot 27, whatever the citation style) and, in the notes style, the citations.
   */
  notes: string[];
  /** The list of references (other styles, when the preset has one), Markdown. */
  references: string[];
  /**
   * Every source cited, in full, with the sections citing it: an investigation's annex, a
   * script's show notes. `n` is the number a numbered citation shows.
   */
  annex: { n: number; entry: string; sections: string[] }[];
  words: number;
  /** Capsules still in Unsorted, which are not part of the piece. */
  unsorted: number;
  /** The front matter (lot 36): the subtitle, the authors, and the abstract, parsed. */
  front: { subtitle: string; authors: Author[]; abstract: MdBlock[] };
  /** What the piece's checks found (lot 36), in the order of the piece. */
  checks: PieceCheck[];
};

/**
 * A problem the piece's checks found (lot 36): a cross-reference that points nowhere, figures
 * referred to while unnumbered, a written block that starts with no link to the one before.
 */
export type PieceCheck = {
  capsuleId: string;
  kind: 'xref' | 'numbering' | 'flow';
  /** What exactly, for an interface to say it in its language: `message` says it in English. */
  code: 'fig-nothing' | 'fig-no-figure' | 'sec-nothing' | 'sec-hidden' | 'sec-empty' | 'numbering' | 'flow';
  /** The cross-reference as written, and the title of what it names or of the block. */
  ref?: string; title?: string;
  message: string;
};

/** "1. Context (2.5 min)": a section's heading, with its timing in a script. */
export function sectionHeading(piece: Piece, s: PieceSection): string {
  const head = s.number ? `${s.number}. ${s.title}` : s.title;
  return piece.mode.script && s.words ? `${head} (${s.minutes} min)` : head;
}

/**
 * The words written around a piece, on its published page and in its exports, in its
 * language (lot 6): English or French, and English for the others until someone translates
 * them. Citations themselves keep English conventions.
 */
export type PieceTerms = {
  notes: string; references: string; showNotes: string; annex: string; citedIn: string; readOut: string;
  /** Lot 36: the abstract's title, the word before a section's number, a note repeating the one before. */
  abstract: string; section: string; ibid: string;
  /** Lot 36: a section's title quoted, when sections are not numbered. */
  quote: (s: string) => string;
  /** Lot 37: the word between the last two authors. */
  and: string;
  /** The table of contents' title (lot 26). */
  contents: string;
  /** The word before a figure's number (lot 34). */
  figure: string;
  by: string; minRead: string; published: string; updated: string; publishedWith: string; chart: string; backToText: string;
  months: readonly string[];
};
const TERMS: Record<'en' | 'fr', PieceTerms> = {
  en: {
    abstract: 'Abstract', section: 'Section', ibid: 'Ibid.', quote: (s) => `“${s}”`, and: 'and',
    notes: 'Notes', references: 'References', showNotes: 'Show notes', annex: 'Annex: the sources', citedIn: 'Cited in', readOut: 'Read out', contents: 'Contents', figure: 'Figure',
    by: 'By', minRead: 'min read', published: 'Published', updated: 'Updated', publishedWith: 'Published with', chart: 'Chart', backToText: 'Back to the text',
    months: ['January', 'February', 'March', 'April', 'May', 'June', 'July', 'August', 'September', 'October', 'November', 'December'],
  },
  fr: {
    abstract: 'Résumé', section: 'Section', ibid: '*Ibid.*', quote: (s) => `«\u00a0${s}\u00a0»`, and: 'et',
    notes: 'Notes', references: 'Références', showNotes: 'Notes de l’épisode', annex: 'Annexe : les sources', citedIn: 'Cité dans', readOut: 'À lire', contents: 'Sommaire', figure: 'Figure',
    by: 'Par', minRead: 'min de lecture', published: 'Publié le', updated: 'mis à jour le', publishedWith: 'Publié avec', chart: 'Graphique', backToText: 'Retour au texte',
    months: ['janvier', 'février', 'mars', 'avril', 'mai', 'juin', 'juillet', 'août', 'septembre', 'octobre', 'novembre', 'décembre'],
  },
};
export const pieceTerms = (lang: string | undefined): PieceTerms => TERMS[lang === 'fr' ? 'fr' : 'en'];

/** The annex or show notes, each entry numbered when the text cites by number. */
export const annexOf = (piece: Piece) => {
  const w = pieceTerms(piece.writing.language);
  return {
    title: piece.mode.script ? w.showNotes : w.annex,
    entries: piece.annex.map((a) => ({
      ...a, entry: piece.writing.citations === 'numbered' ? `[${a.n}] ${a.entry}` : a.entry, where: `${w.citedIn} ${a.sections.join('; ')}.`,
    })),
  };
};

/** Each figure's number, in the order of the piece (lot 34): every block with a picture or a chart. */
export function figureNumbers(piece: Piece): Map<string, number> {
  const out = new Map<string, number>();
  for (const s of piece.sections) for (const b of s.blocks) if (b.figure) out.set(b.capsule.id, out.size + 1);
  return out;
}

/**
 * A figure's caption with its number, when the layout numbers figures (lot 34): "**Figure
 * 2.** Its title. Source: …", the title the chart's own or the capsule's. Markdown, like
 * `caption`; the caption as it is otherwise.
 */
export function numberedCaption(piece: Piece, b: PieceBlock, n: number | undefined, caption: string): string {
  const label = figureLabel(piece, n);
  // Lot 36: the capsule's own caption, in place of its title, numbered or not.
  const own = (b.capsule.caption ?? '').trim();
  if (!label && !own) return caption;
  const title = own || (b.capsule.chart?.title || b.capsule.title).trim();
  const head = label ? `**${md(label)}.** ` : '';
  return `${head}${md(title)}${/[.!?…]$/.test(title) ? '' : '.'}${caption ? ` ${caption}` : ''}`;
}

/**
 * "Figure 2", plain, when the layout numbers figures; '' otherwise. A figure that cannot be
 * drawn keeps its number with it, so no output skips one.
 */
export function figureLabel(piece: Piece, n: number | undefined): string {
  const figures = layoutOf(piece.writing).figures;
  return figures.numbered && n ? `${figures.label || pieceTerms(piece.writing.language).figure} ${n}` : '';
}

export function pieceWords(text: string | undefined): number {
  return text ? countWords(plainText(parseMarkdown(text))) : 0;
}

/**
 * The piece, from the board: topics in order (Unsorted is not part of it), capsules in
 * order. `all` keeps capsules with nothing to show (the editor shows them as gaps); an
 * export leaves them out. `sources` holds the library sources the board cites.
 */
/**
 * A block's own notes numbered among the piece's (lot 27): each ^[note] becomes its number
 * (a `ref`), and its text joins `notes`. The block's citation, numbered after, follows them.
 */
function numberNotes(blocks: MdBlock[], notes: string[]): MdBlock[] {
  const swap = (nodes: Inline[]): Inline[] => nodes.map((n): Inline => {
    if (n.t === 'note') { notes.push(inlineMarkdown(n.c)); return { t: 'ref', n: notes.length }; }
    if (n.t === 'em' || n.t === 'strong' || n.t === 'link') return { ...n, c: swap(n.c) };
    return n;
  });
  return blocks.map((b) => (b.t === 'list' ? { ...b, items: b.items.map(swap) } : { ...b, c: swap(b.c) }));
}

/**
 * Words that link a sentence to the one before (lot 36), for the flow check: English and
 * French, lowercase, longest first where one starts another. A heuristic, said as such.
 */
const CONNECTIVES = [
  // English
  'however', 'but', 'yet', 'still', 'thus', 'therefore', 'hence', 'so', 'then', 'and', 'or', 'nor', 'also', 'moreover', 'furthermore',
  'besides', 'in addition', 'indeed', 'in fact', 'instead', 'meanwhile', 'likewise', 'similarly', 'by contrast', 'in contrast',
  'on the other hand', 'conversely', 'nevertheless', 'nonetheless', 'even so', 'consequently', 'as a result', 'for example',
  'for instance', 'in other words', 'that is', 'this', 'these', 'that', 'those', 'such', 'here', 'there', 'it', 'they', 'which',
  'first', 'second', 'third', 'finally', 'next', 'later', 'earlier', 'after', 'before', 'while', 'whereas', 'although', 'though',
  'if', 'because', 'since', 'as', 'unlike', 'like', 'not only', 'above all', 'in short', 'in sum', 'to sum up', 'overall',
  // French
  'cependant', 'mais', 'pourtant', 'toutefois', 'néanmoins', 'or', 'donc', 'ainsi', 'alors', 'puis', 'ensuite', 'enfin', 'et', 'ou',
  'de plus', 'en outre', 'par ailleurs', 'en effet', 'en fait', 'au contraire', 'à l’inverse', 'à l\'inverse', 'en revanche', 'de même',
  'par conséquent', 'c’est pourquoi', 'c\'est pourquoi', 'par exemple', 'autrement dit', 'c’est-à-dire', 'ce', 'cet', 'cette', 'ces',
  'cela', 'ceci', 'celui', 'celle', 'ceux', 'celles', 'il', 'elle', 'ils', 'elles', 'là', 'd’abord', 'd\'abord', 'premièrement',
  'deuxièmement', 'après', 'avant', 'tandis que', 'alors que', 'bien que', 'si', 'parce que', 'puisque', 'comme', 'contrairement',
  'non seulement', 'surtout', 'bref', 'en somme', 'au total', 'pour autant', 'reste que', 'aussi', 'dès lors', 'de fait', 'certes',
];

/** Whether a text opens with a linking word (lot 36). */
export function opensWithLink(text: string): boolean {
  const start = text.trim().toLowerCase().replace(/^[«“"'(\[\s]+/, '');
  return CONNECTIVES.some((w) => start.startsWith(w) && !/[\p{L}\p{N}]/u.test(start[w.length] ?? ''));
}

export function assemblePiece(board: Board, sources: ReadonlyMap<string, CiteSource>, opts: { all?: boolean } = {}): Piece {
  const writing = writingOf(board);
  const preset = presetOf(writing.preset);
  const style = writing.citations;
  const layout = layoutOf(writing);
  const terms = pieceTerms(writing.language);
  const notes: string[] = [];
  const checks: PieceCheck[] = [];
  const cited = new Map<string, { source: CiteSource | null; text: string; n: number; sections: string[] }>();
  // Numbered style numbers sources in the order they are first cited.
  const citeOnce = (key: string, source: CiteSource | null, text: string, section: string) => {
    let c = cited.get(key);
    if (!c) { c = { source, text, n: cited.size + 1, sections: [] }; cited.set(key, c); }
    if (!c.sections.includes(section)) c.sections.push(section);
    return c;
  };
  // Lot 36: the citation note just written (to say "Ibid." after it), and the sources cited in full.
  let lastNote = null as { key: string; locator: string; at: number } | null;
  const inFull = new Set<string>();

  const topics = board.topics.filter((t) => t.id !== INBOX);
  // A bare file name from an imported board was never uploaded: there is nothing to show.
  const imageOf = (c: Capsule) => (/^(file:|https:\/\/)/.test(c.image) ? c.image : '');
  const figureKindOf = (c: Capsule) => (c.chart && c.sourceId ? 'chart' : imageOf(c) ? 'image' : null);
  const inTopic = (id: string) => board.capsules.filter((c) => c.topic === id).sort(byOrder);

  // Lot 36: what cross-references point to, known before the text is read: each figure's
  // number in the order of the piece, each shown section's number.
  const figureNo = new Map<string, number>();
  for (const t of topics) for (const c of inTopic(t.id)) if (figureKindOf(c)) figureNo.set(c.id, figureNo.size + 1);
  // A section is printed when a capsule in it has text or a figure; only those shown with a
  // heading take a number, so the numbers in references are the ones a reader sees.
  const printed = (t: Topic) => inTopic(t.id).some((c) => figureKindOf(c) || (c.text && parseMarkdown(c.text).length));
  const numbered = preset.export.numbered;
  const sectionNo = new Map<string, number>();
  for (const t of topics) if (!t.hideHeading && printed(t)) sectionNo.set(t.id, sectionNo.size + 1);
  const sectionRef = (t: Topic) => {
    const n = sectionNo.get(t.id);
    return !n ? '' : numbered ? `${terms.section} ${n}` : terms.quote(t.heading || t.title);
  };
  const figureWord = layout.figures.label || terms.figure;
  let figureRefs = 0;
  const xrefWords = (capsuleId: string) => (kind: 'fig' | 'sec', id: string): string => {
    if (kind === 'fig') {
      figureRefs += 1;
      const n = figureNo.get(id);
      if (n) return `${figureWord} ${n}`;
      const c = board.capsules.find((x) => x.id === id);
      const ref = `{fig:${id}}`;
      checks.push(c
        ? { capsuleId, kind: 'xref', code: 'fig-no-figure', ref, title: c.title, message: `${ref} points to “${c.title}”, which has no picture or chart in the piece.` }
        : { capsuleId, kind: 'xref', code: 'fig-nothing', ref, message: `${ref} points to no capsule.` });
      return `${figureWord} ??`;
    }
    const t = topics.find((x) => x.id === id);
    const words = t ? sectionRef(t) : '';
    if (words) return words;
    const ref = `{sec:${id}}`;
    checks.push(!t
      ? { capsuleId, kind: 'xref', code: 'sec-nothing', ref, message: `${ref} points to no section.` }
      : t.hideHeading
        ? { capsuleId, kind: 'xref', code: 'sec-hidden', ref, title: t.title, message: `${ref} points to “${t.title}”, whose heading is hidden.` }
        : { capsuleId, kind: 'xref', code: 'sec-empty', ref, title: t.title, message: `${ref} points to “${t.title}”, which has nothing written yet.` });
    return `${terms.section} ??`;
  };
  const resolved = (blocks: MdBlock[], capsuleId: string) => (xrefsIn(blocks).length ? resolveXrefs(blocks, xrefWords(capsuleId)) : blocks);

  // The front matter (lot 36): its notes come first, as it does.
  const abstract = writing.abstract ? numberNotes(resolved(parseMarkdown(writing.abstract), ''), notes) : [];

  const sections: PieceSection[] = [];
  for (const topic of topics) {
    const hidden = Boolean(topic.hideHeading);
    const number = numbered && sectionNo.has(topic.id) ? String(sectionNo.get(topic.id)) : '';
    const title = topic.heading || topic.title;
    // An annex and show notes name a section by its heading; a hidden one by its title.
    const heading = number ? `${number}. ${title}` : title;
    const blocks: PieceBlock[] = [];
    let previous = false;
    for (const capsule of inTopic(topic.id)) {
      const written = capsule.text ? resolved(parseMarkdown(capsule.text), capsule.id) : [];
      const figureKind = figureKindOf(capsule);
      if (!opts.all && !written.length && !figureKind) continue;
      const parsed = numberNotes(written, notes);
      const source = capsule.sourceId ? sources.get(capsule.sourceId) ?? null : null;
      const free = !source && capsule.source ? capsule.source : '';
      const locator = capsule.locator ?? '';
      let cite: PieceBlock['cite'] = null;
      let caption = '';
      // An empty block cites nothing yet, in the editor too: the numbers match the export.
      if ((source || free) && (parsed.length || figureKind)) {
        const key = source ? `s:${source.id}` : `t:${free}`;
        const c = citeOnce(key, source, free, heading);
        const full = source ? noteText(source, locator) : end([md(free), md(locator)].filter(Boolean).join(', '));
        // Lot 36: a figure's source line without links (they are in the notes and references).
        const plain = free.replace(/\s*<?https?:\/\/[^\s>]+>?/g, '').replace(/[\s,;:–—-]+$/, '').trim();
        caption = source ? `Source: ${noteText(source, '', { link: false })}` : plain ? `Source: ${end(md(plain))}` : '';
        // Only written words are cited in the text: a figure has its source line, an empty block nothing yet.
        if (parsed.length) {
          if (style === 'notes') {
            // Lot 36: right after a note to the same source, "Ibid."; after one in full, the short form.
            let text = full;
            // A whole work cited right after one of its pages is not "Ibid." (which would mean that page).
            if (lastNote?.key === key && lastNote.at === notes.length && !(lastNote.locator && !locator)) {
              text = locator && locator !== lastNote.locator ? end(`${terms.ibid}, ${md(locator)}`) : terms.ibid;
            } else if (inFull.has(key) && source) text = shortNoteText(source, locator);
            notes.push(text);
            inFull.add(key);
            lastNote = { key, locator, at: notes.length };
            cite = { note: notes.length };
          }
          else if (style === 'author-date') cite = { mark: `(${source ? nameYear(source) : md(free)}${locator ? `, ${md(locator)}` : ''})` };
          else cite = { mark: `[${c.n}${locator ? `, ${md(locator)}` : ''}]` };
        }
      }
      const words = parsed.length ? countWords(plainText(parsed)) : 0;
      // Lot 36: the flow check, for a written block after another in the section.
      if (parsed.length && previous && !capsule.connector?.trim()) {
        const first = parsed.find((x) => x.t !== 'h');
        const opening = first ? (first.t === 'list' ? inlineText(first.items[0] ?? []) : inlineText(first.c)) : '';
        if (opening && !opensWithLink(opening)) {
          checks.push({ capsuleId: capsule.id, kind: 'flow', code: 'flow', title: capsule.title, message: `“${capsule.title}” starts with no link to the block before it: write a connector, or open with one.` });
        }
      }
      if (parsed.length) previous = true;
      blocks.push({
        capsule, blocks: parsed, words, cite, readOut: capsule.type === 'quote',
        figure: figureKind ? { kind: figureKind, caption } : null,
      });
    }
    const words = blocks.reduce((s, b) => s + b.words, 0);
    sections.push({
      topic, number, title, hidden, newPage: Boolean(topic.newPage), ref: sectionRef(topic),
      blocks, words, minutes: Math.round((words / WORDS_PER_MINUTE) * 10) / 10,
    });
  }
  if (figureRefs && !layout.figures.numbered) {
    checks.unshift({ capsuleId: '', kind: 'numbering', code: 'numbering', message: 'The text refers to figures by number, but the figures’ captions are not numbered: turn on “Number the figures” in the layout.' });
  }

  const all = [...cited.values()];
  const entry = (c: (typeof all)[number]) => (c.source ? referenceEntry(c.source, style) : end(md(c.text)));
  // Numbered keeps the order of first citation; the others sort by author and year.
  const ordered = style === 'numbered' ? all : all.slice().sort((a, b) => {
    const ka = a.source ? sortKey(a.source) : a.text.toLowerCase();
    const kb = b.source ? sortKey(b.source) : b.text.toLowerCase();
    return ka < kb ? -1 : ka > kb ? 1 : 0;
  });
  // Marks in the text need a list to point to: one comes with them when the preset has
  // neither a bibliography nor an annex (notes carry the whole citation themselves).
  const annexed = preset.export.annex || preset.export.script;
  const listed = preset.export.bibliography || (style !== 'notes' && !annexed);
  const references = listed ? ordered.map((c) => (style === 'numbered' ? `[${c.n}] ${entry(c)}` : entry(c))) : [];
  return {
    writing,
    mode: preset.export,
    sections,
    notes,
    references,
    annex: annexed ? ordered.map((c) => ({ n: c.n, entry: entry(c), sections: c.sections })) : [],
    words: sections.reduce((s, x) => s + x.words, 0),
    unsorted: board.capsules.filter((c) => c.topic === INBOX).length,
    front: { subtitle: writing.subtitle ?? '', authors: authorsOf(writing), abstract },
    checks,
  };
}
