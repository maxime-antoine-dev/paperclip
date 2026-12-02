// The source library (lot 2): one per account. A source is the document material comes from
// (an article, a book, a web page...) with its citation fields. Capsules point to a source,
// with a locator such as a page or a timestamp. Shared by the browser and the server.
//
// A source's kind says what the document is. It is not a capsule's kind, which says what the
// material is in the piece (a quote, an event...). Both stay.

export const SOURCE_KINDS = [
  { id: 'article', label: 'Scholarly article' },
  { id: 'news', label: 'News article' },
  { id: 'book', label: 'Book' },
  { id: 'chapter', label: 'Book chapter' },
  { id: 'report', label: 'Report' },
  { id: 'statistics', label: 'Statistics and datasets' },
  { id: 'web', label: 'Web page' },
  { id: 'video', label: 'Video' },
  { id: 'audio', label: 'Podcast and audio' },
  { id: 'interview', label: 'Interview' },
  { id: 'official', label: 'Official document' },
  { id: 'social', label: 'Social media post' },
  { id: 'image', label: 'Image or artwork' },
  { id: 'thesis', label: 'Thesis' },
  { id: 'other', label: 'Other' },
] as const;

export type SourceKindId = (typeof SOURCE_KINDS)[number]['id'];
export const SOURCE_KIND_IDS: ReadonlySet<string> = new Set(SOURCE_KINDS.map((k) => k.id));
export const SOURCE_KIND_LABEL: Record<SourceKindId, string> = Object.fromEntries(SOURCE_KINDS.map((k) => [k.id, k.label])) as Record<SourceKindId, string>;

/**
 * Who may see a source in your library once friends exist (lot 5). "private" is the
 * "Hide from friends" checkbox. People in a project that cites a source always see it.
 */
export type Visibility = 'friends' | 'private';

/** The fields a person edits. The import format and the library export use the same names. */
export type SourceFields = {
  kind: SourceKindId;
  /** True while the kind is a weak guess that nobody confirmed. Lot 3's AI settles these. */
  kindUnsure: boolean;
  title: string;
  /** One name per entry, written as the person wants ("Arendt, Hannah" or "Hannah Arendt"). */
  authors: string[];
  year: number | null;
  /** The journal, newspaper or website, or the book a chapter belongs to. */
  publishedIn: string;
  publisher: string;
  doi: string;
  isbn: string;
  url: string;
  /** When a web page was read, as YYYY-MM-DD. */
  accessed: string;
  pages: string;
  tags: string[];
  /** Private to the owner: never shown to people in a shared project, nor to friends. */
  note: string;
  /** What still needs verifying, like a capsule's "to check". Empty once checked. */
  check: string;
  visibility: Visibility;
};

export type SourceFile = { name: string; mime: string; size: number };

export type Source = SourceFields & {
  id: string;
  file: SourceFile | null;
  createdAt: string;
  updatedAt: string;
  /** Lot 5: whose library it was copied from (their name then). Absent on every other source. */
  copiedFrom?: string;
};

/** A source in your own library, with the projects you can open that cite it. */
export type LibrarySource = Source & { projects: { id: string; title: string }[] };

/**
 * A source as people in a project see it: the citation and whether a document is attached,
 * without the owner's note, "to check" note or visibility.
 */
export type ProjectSource = Omit<Source, 'note' | 'check' | 'visibility'> & {
  owner: { id: string; name: string };
};

/**
 * A friend's source, as you see it in their library (lot 5): the citation only, without
 * their notes, their visibility or their document.
 */
export type FriendSource = Omit<Source, 'note' | 'check' | 'visibility' | 'file' | 'copiedFrom'> & {
  owner: { id: string; name: string };
};

export const SOURCE_LIMITS = {
  text: {
    // accessed: room for "3 November 2026" or a timestamp on the way in; stored as YYYY-MM-DD.
    title: 500, publishedIn: 300, publisher: 300, doi: 200, isbn: 40, url: 2000, accessed: 40, pages: 60,
    note: 20000, check: 2000,
  },
  authors: 50,
  author: 200,
  tags: 20,
  tag: 40,
  /** Sources in one import. */
  perImport: 2000,
} as const;

export function emptySource(): SourceFields {
  return {
    kind: 'other', kindUnsure: true, title: '', authors: [], year: null, publishedIn: '', publisher: '', doi: '',
    isbn: '', url: '', accessed: '', pages: '', tags: [], note: '', check: '', visibility: 'friends',
  };
}

// ---- Cleaning -------------------------------------------------------------------------------

/** A problem the person can fix; anything else is a bug. */
export class SourceError extends Error {
  readonly userFacing = true;
}

type TextKey = keyof typeof SOURCE_LIMITS.text;
const LABEL: Record<TextKey, string> = {
  title: 'title', publishedIn: '"published in"', publisher: 'publisher', doi: 'DOI', isbn: 'ISBN', url: 'link',
  accessed: 'accessed date', pages: 'pages', note: 'note', check: '"to check" note',
};
const TEXT_KEYS = Object.keys(SOURCE_LIMITS.text) as TextKey[];

const isObj = (v: unknown): v is Record<string, unknown> => typeof v === 'object' && v !== null && !Array.isArray(v);
const oneLine = (s: string) => s.replace(/\s+/g, ' ').trim();

/**
 * Reads a year from 2019, "2019", "2019a", "3 May 2019" or "-400". Null when there is none
 * ("", "n.d."), undefined when the value is not a year at all.
 */
export function readYear(v: unknown): number | null | undefined {
  if (v == null) return null;
  if (typeof v === 'number') return Number.isInteger(v) && Math.abs(v) <= 9999 ? v : undefined;
  if (typeof v !== 'string') return undefined;
  const s = v.trim();
  if (!s || /^(n\.?\s?d\.?|s\.?\s?d\.?|unknown|undated|none|null)$/i.test(s)) return null;
  const four = s.match(/(?<!\d)\d{4}(?!\d)/);
  if (four) return Number(four[0]);
  const bare = s.match(/^-?\d{1,4}$/);
  return bare ? Number(bare[0]) : undefined;
}

function list(v: unknown, splitter: RegExp): string[] {
  if (Array.isArray(v)) return v.flatMap((x) => (typeof x === 'string' ? [x] : isObj(x) ? [nameOf(x)] : []));
  if (typeof v === 'string') return v.split(splitter);
  return [];
}

/** CSL-style author objects ({family, given} or {literal}) as one name. */
function nameOf(o: Record<string, unknown>): string {
  if (typeof o.literal === 'string') return o.literal;
  if (typeof o.name === 'string') return o.name;
  const family = typeof o.family === 'string' ? o.family : typeof o.last === 'string' ? o.last : '';
  const given = typeof o.given === 'string' ? o.given : typeof o.first === 'string' ? o.first : '';
  return family && given ? `${family}, ${given}` : family || given;
}

/**
 * Validates the source fields present in `input` and returns only those. In strict mode (the
 * API) a value that does not fit throws SourceError; in lenient mode (imports) it is cut or
 * dropped, and `warn` hears why.
 */
export function cleanSourceFields(
  input: Record<string, unknown>,
  opts: { lenient?: boolean; warn?: (message: string) => void } = {},
): Partial<SourceFields> {
  const out: Partial<SourceFields> = {};
  const problem = (message: string) => {
    if (!opts.lenient) throw new SourceError(message);
    opts.warn?.(message);
  };
  for (const k of TEXT_KEYS) {
    if (!(k in input)) continue;
    const raw = input[k];
    if (raw == null) { out[k] = ''; continue; }
    if (typeof raw !== 'string' && typeof raw !== 'number') { problem(`The ${LABEL[k]} must be text.`); continue; }
    let v = String(raw).replace(/\r\n/g, '\n').trim();
    if (k !== 'note' && k !== 'check') v = oneLine(v);
    const max = SOURCE_LIMITS.text[k];
    if (v.length > max) {
      problem(`The ${LABEL[k]} is too long (${v.length} characters, at most ${max}).`);
      v = v.slice(0, max);
    }
    out[k] = v;
  }
  if (out.doi) out.doi = cleanDoi(out.doi);
  if (out.isbn) out.isbn = out.isbn.replace(/^isbn(-1[03])?:?\s*/i, '');
  if (out.accessed && !/^\d{4}-\d{2}-\d{2}$/.test(out.accessed)) {
    const d = Date.parse(out.accessed);
    if (Number.isNaN(d)) { problem(`The accessed date "${out.accessed}" is not a date (use YYYY-MM-DD).`); out.accessed = ''; }
    else out.accessed = new Date(d).toISOString().slice(0, 10);
  }
  if ('kind' in input) {
    const kind = readSourceKind(input.kind);
    if (kind) out.kind = kind;
    else problem(`Unknown kind of source "${String(input.kind)}".`);
  }
  if ('kindUnsure' in input) out.kindUnsure = Boolean(input.kindUnsure);
  if ('year' in input) {
    const y = readYear(input.year);
    if (y === undefined) problem(`The year "${String(input.year)}" is not a year.`);
    else out.year = y;
  }
  if ('authors' in input) {
    const names = list(input.authors, /\s*;\s*|\n/).map(oneLine).filter(Boolean);
    if (names.length > SOURCE_LIMITS.authors) problem(`At most ${SOURCE_LIMITS.authors} authors (${names.length} given).`);
    if (names.some((n) => n.length > SOURCE_LIMITS.author)) problem(`An author's name has at most ${SOURCE_LIMITS.author} characters.`);
    out.authors = names.slice(0, SOURCE_LIMITS.authors).map((n) => n.slice(0, SOURCE_LIMITS.author));
  }
  if ('tags' in input) {
    const seen = new Set<string>();
    const tags: string[] = [];
    for (const t of list(input.tags, /\s*[,;]\s*/).map(oneLine)) {
      const tag = t.replace(/^#/, '').slice(0, SOURCE_LIMITS.tag);
      if (tag && !seen.has(tag.toLowerCase())) { seen.add(tag.toLowerCase()); tags.push(tag); }
    }
    if (tags.length > SOURCE_LIMITS.tags) problem(`At most ${SOURCE_LIMITS.tags} tags (${tags.length} given).`);
    out.tags = tags.slice(0, SOURCE_LIMITS.tags);
  }
  if ('visibility' in input) {
    if (input.visibility === 'friends' || input.visibility === 'private') out.visibility = input.visibility;
    else problem('The visibility must be "friends" or "private".');
  }
  return out;
}

/** A complete, valid source from untrusted input, filling defaults and guessing the kind if absent. */
export function completeSource(input: Record<string, unknown>, opts: { lenient?: boolean; warn?: (m: string) => void; fileName?: string; mime?: string } = {}): SourceFields {
  const cleaned = cleanSourceFields(input, opts);
  const f = { ...emptySource(), ...cleaned };
  if (!cleaned.kind) {
    const g = guessKind({ doi: f.doi, isbn: f.isbn, url: f.url, fileName: opts.fileName, mime: opts.mime });
    f.kind = g.kind;
    f.kindUnsure = !g.sure;
  } else if (!('kindUnsure' in input)) {
    f.kindUnsure = false;
  }
  return f;
}

const KIND_WORDS: Record<string, SourceKindId> = {
  'scholarly article': 'article', 'journal article': 'article', 'academic article': 'article', paper: 'article',
  'research paper': 'article', study: 'article', preprint: 'article', 'conference paper': 'article', scholarly: 'article',
  newspaper: 'news', 'news article': 'news', press: 'news', 'magazine article': 'news', magazine: 'news', 'press article': 'news',
  'book chapter': 'chapter', 'statistics and datasets': 'statistics', dataset: 'statistics', data: 'statistics',
  stats: 'statistics', statistic: 'statistics', 'web page': 'web', webpage: 'web', website: 'web', blog: 'web',
  'blog post': 'web', page: 'web', 'web site': 'web', podcast: 'audio', 'podcast and audio': 'audio', radio: 'audio',
  'official document': 'official', law: 'official', ruling: 'official', standard: 'official', legislation: 'official',
  'court decision': 'official', judgment: 'official', regulation: 'official', 'government document': 'official',
  'social media post': 'social', tweet: 'social', post: 'social', 'social media': 'social',
  'image or artwork': 'image', artwork: 'image', photo: 'image', photograph: 'image', picture: 'image', painting: 'image',
  dissertation: 'thesis', 'phd thesis': 'thesis', 'master thesis': 'thesis', "master's thesis": 'thesis',
  film: 'video', documentary: 'video', movie: 'video',
};

/** A kind id from an id, a label or a common synonym ("journal article", "dataset"...). */
export function readSourceKind(v: unknown): SourceKindId | null {
  if (typeof v !== 'string') return null;
  const s = v.trim().toLowerCase().replace(/[_-]+/g, ' ');
  if (SOURCE_KIND_IDS.has(s)) return s as SourceKindId;
  const byLabel = SOURCE_KINDS.find((k) => k.label.toLowerCase() === s);
  if (byLabel) return byLabel.id;
  return KIND_WORDS[s] ?? KIND_WORDS[s.replace(/s$/, '')] ?? null;
}

// ---- Identifiers and duplicates ---------------------------------------------------------------

/** "https://doi.org/10.1000/XYZ" or "doi:10.1000/XYZ" becomes "10.1000/XYZ". */
export function cleanDoi(v: string): string {
  return v.trim().replace(/^(https?:\/\/)?(dx\.)?doi\.org\//i, '').replace(/^doi:\s*/i, '').trim();
}

const DOI_RE = /^10\.\d{4,9}\/\S+$/;

/** The 13-digit form of a valid ISBN-10 or ISBN-13, or null. */
export function isbn13(v: string): string | null {
  const s = v.replace(/[^0-9Xx]/g, '').toUpperCase();
  if (s.length === 13 && /^\d{13}$/.test(s)) {
    const sum = [...s].reduce((acc, d, i) => acc + Number(d) * (i % 2 ? 3 : 1), 0);
    return sum % 10 === 0 ? s : null;
  }
  if (s.length === 10 && /^\d{9}[\dX]$/.test(s)) {
    const sum = [...s].reduce((acc, d, i) => acc + (d === 'X' ? 10 : Number(d)) * (10 - i), 0);
    if (sum % 11 !== 0) return null;
    const core = `978${s.slice(0, 9)}`;
    const check = (10 - ([...core].reduce((acc, d, i) => acc + Number(d) * (i % 2 ? 3 : 1), 0) % 10)) % 10;
    return core + check;
  }
  return null;
}

const TRACKING = /^(utm_\w+|fbclid|gclid|dclid|msclkid|mc_cid|mc_eid|ref|ref_src|igshid|si|_hsenc|_hsmi)$/i;

/** The same page written two ways gives the same key: no scheme, www, fragment or tracking. */
export function urlKey(v: string): string | null {
  let u: URL;
  try { u = new URL(v.trim()); } catch { return null; }
  if (u.protocol !== 'http:' && u.protocol !== 'https:') return null;
  const host = u.hostname.toLowerCase().replace(/^(www|m|mobile)\./, '');
  if (host === 'youtu.be') return `youtube.com/watch?v=${u.pathname.slice(1)}`;
  if (host === 'youtube.com' && u.searchParams.get('v')) return `youtube.com/watch?v=${u.searchParams.get('v')}`;
  const params = [...u.searchParams.entries()].filter(([k]) => !TRACKING.test(k))
    .sort(([a], [b]) => (a < b ? -1 : a > b ? 1 : 0));
  const query = params.length ? `?${new URLSearchParams(params).toString()}` : '';
  const path = u.pathname.replace(/\/+$/, '');
  return `${host}${path}${query}`;
}

/** Keys under which two sources count as the same: DOI, ISBN-13, normalized link. */
export function sourceKeys(s: Pick<SourceFields, 'doi' | 'isbn' | 'url'>): string[] {
  const keys: string[] = [];
  const doi = cleanDoi(s.doi || '');
  if (DOI_RE.test(doi)) keys.push(`doi:${doi.toLowerCase()}`);
  const isbn = s.isbn ? isbn13(s.isbn) : null;
  if (isbn) keys.push(`isbn:${isbn}`);
  if (s.url) {
    const fromUrl = cleanDoi(s.url);
    if (fromUrl !== s.url.trim() && DOI_RE.test(fromUrl)) keys.push(`doi:${fromUrl.toLowerCase()}`);
    const k = urlKey(s.url);
    if (k) keys.push(`url:${k}`);
  }
  return keys;
}

/** An index of a library by key, to find duplicates in one pass. */
export function duplicateIndex<T extends Pick<SourceFields, 'doi' | 'isbn' | 'url'>>(library: T[]): Map<string, T> {
  const index = new Map<string, T>();
  for (const s of library) for (const k of sourceKeys(s)) if (!index.has(k)) index.set(k, s);
  return index;
}

export function findDuplicate<T>(candidate: Pick<SourceFields, 'doi' | 'isbn' | 'url'>, index: Map<string, T>): T | null {
  for (const k of sourceKeys(candidate)) {
    const hit = index.get(k);
    if (hit) return hit;
  }
  return null;
}

/** True when nothing lets a reader find the source again: no DOI, ISBN, link or document. */
export function hasNoIdentifier(s: Pick<SourceFields, 'doi' | 'isbn' | 'url'>, file?: unknown): boolean {
  return !s.doi.trim() && !s.isbn.trim() && !s.url.trim() && !file;
}

// ---- Guessing the kind ------------------------------------------------------------------------

const HOSTS: [SourceKindId, RegExp][] = [
  ['video', /(^|\.)(youtube\.com|youtu\.be|vimeo\.com|dailymotion\.com|ted\.com|twitch\.tv|peertube\.\w+)$/],
  ['audio', /(^|\.)(podcasts\.apple\.com|soundcloud\.com|deezer\.com|podcasts\.google\.com|radiofrance\.fr|castbox\.fm|overcast\.fm|pca\.st|podbean\.com|acast\.com)$/],
  ['social', /(^|\.)(twitter\.com|x\.com|bsky\.app|threads\.net|instagram\.com|facebook\.com|tiktok\.com|reddit\.com|mastodon\.social|t\.me)$/],
  ['article', /(^|\.)(doi\.org|arxiv\.org|pubmed\.ncbi\.nlm\.nih\.gov|ncbi\.nlm\.nih\.gov|jstor\.org|sciencedirect\.com|link\.springer\.com|onlinelibrary\.wiley\.com|nature\.com|science\.org|tandfonline\.com|hal\.science|hal\.archives-ouvertes\.fr|researchgate\.net|ssrn\.com|papers\.ssrn\.com|journals\.plos\.org|biorxiv\.org|medrxiv\.org|semanticscholar\.org|cairn\.info|persee\.fr|openedition\.org|academic\.oup\.com|cambridge\.org|journals\.sagepub\.com|pnas\.org|thelancet\.com|bmj\.com|nejm\.org|cell\.com|frontiersin\.org|mdpi\.com|elifesciences\.org|aeaweb\.org|nber\.org)$/],
  ['statistics', /(^|\.)(insee\.fr|data\.gouv\.fr|data\.worldbank\.org|ourworldindata\.org|data\.oecd\.org|stats\.oecd\.org|data-explorer\.oecd\.org|census\.gov|bls\.gov|ons\.gov\.uk|destatis\.de|statista\.com|data\.un\.org|ilostat\.ilo\.org|data\.europa\.eu|kaggle\.com|fred\.stlouisfed\.org|gapminder\.org|data\.who\.int|istat\.it|ine\.es|cbs\.nl|statcan\.gc\.ca|abs\.gov\.au)$/],
  ['official', /(^|\.)(legifrance\.gouv\.fr|eur-lex\.europa\.eu|legislation\.gov\.uk|congress\.gov|govinfo\.gov|federalregister\.gov|conseil-constitutionnel\.fr|conseil-etat\.fr|courdecassation\.fr|curia\.europa\.eu|hudoc\.echr\.coe\.int|supremecourt\.gov|iso\.org|assemblee-nationale\.fr|senat\.fr|gesetze-im-internet\.de|boe\.es|normattiva\.it|un\.org|europarl\.europa\.eu)$/],
  ['thesis', /(^|\.)(theses\.fr|theses\.hal\.science|dart-europe\.org|ethos\.bl\.uk|oatd\.org)$/],
  ['book', /(^|\.)(books\.google\.\w+|openlibrary\.org|worldcat\.org|goodreads\.com|gallica\.bnf\.fr|gutenberg\.org|archive\.org)$/],
  ['image', /(^|\.)(flickr\.com|commons\.wikimedia\.org|upload\.wikimedia\.org|unsplash\.com|artsandculture\.google\.com|metmuseum\.org|louvre\.fr|moma\.org|rijksmuseum\.nl|nationalgallery\.org\.uk|getty\.edu|gettyimages\.\w+)$/],
  ['news', /(^|\.)(nytimes\.com|washingtonpost\.com|theguardian\.com|bbc\.co\.uk|bbc\.com|reuters\.com|apnews\.com|lemonde\.fr|lefigaro\.fr|liberation\.fr|francetvinfo\.fr|franceinfo\.fr|spiegel\.de|zeit\.de|faz\.net|sueddeutsche\.de|welt\.de|elpais\.com|elmundo\.es|lavanguardia\.com|corriere\.it|repubblica\.it|ft\.com|economist\.com|wsj\.com|bloomberg\.com|cnn\.com|npr\.org|aljazeera\.com|politico\.com|politico\.eu|axios\.com|theatlantic\.com|newyorker\.com|lesechos\.fr|mediapart\.fr|la-croix\.com|ouest-france\.fr|20minutes\.fr|huffpost\.com|vox\.com|time\.com|usatoday\.com|latimes\.com|independent\.co\.uk|telegraph\.co\.uk|nzz\.ch|letemps\.ch|rts\.ch|rtbf\.be|lesoir\.be|ledevoir\.com|lapresse\.ca|radio-canada\.ca|france24\.com|rfi\.fr|euronews\.com|dw\.com|theconversation\.com|courrierinternational\.com|lexpress\.fr|lepoint\.fr|nouvelobs\.com|leparisien\.fr|humanite\.fr|marianne\.net|telerama\.fr|slate\.fr|slate\.com|nikkei\.com|scmp\.com|theglobeandmail\.com|smh\.com\.au|abc\.net\.au|cbc\.ca|nbcnews\.com|cbsnews\.com|abcnews\.go\.com|foxnews\.com|forbes\.com|businessinsider\.com|wired\.com|arstechnica\.com|theverge\.com|propublica\.org)$/],
  ['web', /(^|\.)(wikipedia\.org|wikimedia\.org|wiktionary\.org|britannica\.com|medium\.com|substack\.com|github\.com)$/],
];

const DOC_EXT: [SourceKindId, RegExp, boolean][] = [
  ['image', /\.(png|jpe?g|gif|webp|avif|tiff?|bmp|heic)$/i, true],
  ['video', /\.(mp4|mov|webm|mkv|avi)$/i, true],
  ['audio', /\.(mp3|m4a|wav|ogg|oga|flac|aac)$/i, false],
  ['statistics', /\.(csv|tsv|xlsx?|ods|json|parquet|sav|dta)$/i, false],
  ['book', /\.(epub|mobi)$/i, false],
  ['report', /\.pdf$/i, false],
  ['other', /\.(docx?|odt|rtf|txt|md|pages)$/i, false],
];

/**
 * A first idea of what kind of document this is, from its identifiers, link and file type.
 * `sure` is false for weak guesses: lot 3's AI and the person settle those.
 */
export function guessKind(s: { doi?: string; isbn?: string; url?: string; fileName?: string; mime?: string }): { kind: SourceKindId; sure: boolean } {
  const doi = cleanDoi(s.doi || '').toLowerCase();
  if (doi) {
    if (/^10\.(5281\/zenodo|6084\/m9\.figshare|5061\/dryad|7910\/dvn|3886\/icpsr)/.test(doi)) return { kind: 'statistics', sure: false };
    if (/^10\.1007\/978-/.test(doi)) return { kind: 'chapter', sure: false };
    return { kind: 'article', sure: true };
  }
  if (s.isbn && s.isbn.replace(/[^0-9Xx]/g, '').length >= 10) return { kind: 'book', sure: true };
  if (s.url) {
    let u: URL | null = null;
    try { u = new URL(s.url.trim()); } catch { /* not a link */ }
    if (u) {
      const host = u.hostname.toLowerCase().replace(/^www\./, '');
      if (host === 'linkedin.com' && /^\/(posts|feed)\//.test(u.pathname)) return { kind: 'social', sure: true };
      if (host === 'open.spotify.com' && /^\/(episode|show)\//.test(u.pathname)) return { kind: 'audio', sure: true };
      if (host === 'ec.europa.eu' && u.pathname.startsWith('/eurostat')) return { kind: 'statistics', sure: true };
      if (host.startsWith('data.') || host.startsWith('stats.')) return { kind: 'statistics', sure: false };
      for (const [kind, re] of HOSTS) if (re.test(host)) return { kind, sure: true };
      for (const [kind, re, sure] of DOC_EXT) if (re.test(u.pathname)) return { kind, sure };
      if (/(^|\.)gouv\.fr$|(^|\.)gov(\.\w\w)?$|(^|\.)europa\.eu$/.test(host)) return { kind: 'official', sure: false };
      return { kind: 'web', sure: false };
    }
  }
  const mime = (s.mime || '').toLowerCase();
  if (mime.startsWith('image/')) return { kind: 'image', sure: true };
  if (mime.startsWith('video/')) return { kind: 'video', sure: true };
  if (mime.startsWith('audio/')) return { kind: 'audio', sure: false };
  if (s.fileName) for (const [kind, re, sure] of DOC_EXT) if (re.test(s.fileName)) return { kind, sure };
  return { kind: 'other', sure: false };
}

/** The capsule kind that suits material taken from a source of this kind. */
export function capsuleKindFor(kind: SourceKindId): 'picture' | 'external' | 'study' {
  if (kind === 'image') return 'picture';
  if (kind === 'statistics') return 'external';
  return 'study';
}

// ---- Documents ------------------------------------------------------------------------------

/**
 * Files a source can hold. Anything else is refused: HTML and SVG can carry scripts. PDFs,
 * images and audio open in the browser; the others download.
 */
export const DOCUMENT_TYPES: Record<string, { label: string; ext: string[]; inline: boolean }> = {
  'application/pdf': { label: 'PDF', ext: ['pdf'], inline: true },
  'image/png': { label: 'PNG image', ext: ['png'], inline: true },
  'image/jpeg': { label: 'JPEG image', ext: ['jpg', 'jpeg'], inline: true },
  'image/gif': { label: 'GIF image', ext: ['gif'], inline: true },
  'image/webp': { label: 'WebP image', ext: ['webp'], inline: true },
  'image/avif': { label: 'AVIF image', ext: ['avif'], inline: true },
  'application/msword': { label: 'Word document', ext: ['doc'], inline: false },
  'application/vnd.openxmlformats-officedocument.wordprocessingml.document': { label: 'Word document', ext: ['docx'], inline: false },
  'application/vnd.oasis.opendocument.text': { label: 'OpenDocument text', ext: ['odt'], inline: false },
  'application/rtf': { label: 'RTF document', ext: ['rtf'], inline: false },
  'application/epub+zip': { label: 'EPUB book', ext: ['epub'], inline: false },
  'text/plain': { label: 'Text file', ext: ['txt'], inline: false },
  'text/markdown': { label: 'Markdown file', ext: ['md', 'markdown'], inline: false },
  'text/csv': { label: 'CSV table', ext: ['csv'], inline: false },
  'text/tab-separated-values': { label: 'TSV table', ext: ['tsv', 'tab'], inline: false },
  'application/json': { label: 'JSON data', ext: ['json'], inline: false },
  'application/vnd.ms-excel': { label: 'Excel sheet', ext: ['xls'], inline: false },
  'application/vnd.openxmlformats-officedocument.spreadsheetml.sheet': { label: 'Excel sheet', ext: ['xlsx'], inline: false },
  'application/vnd.oasis.opendocument.spreadsheet': { label: 'OpenDocument sheet', ext: ['ods'], inline: false },
  'audio/mpeg': { label: 'MP3 audio', ext: ['mp3'], inline: true },
  'audio/mp4': { label: 'M4A audio', ext: ['m4a'], inline: true },
  'audio/ogg': { label: 'Ogg audio', ext: ['ogg', 'oga'], inline: true },
  'audio/wav': { label: 'WAV audio', ext: ['wav'], inline: true },
};

const ALIASES: Record<string, string> = {
  'text/rtf': 'application/rtf', 'text/x-markdown': 'text/markdown', 'audio/x-m4a': 'audio/mp4', 'audio/mp3': 'audio/mpeg',
  'audio/x-wav': 'audio/wav', 'audio/wave': 'audio/wav', 'image/jpg': 'image/jpeg', 'application/csv': 'text/csv',
};

/** The accepted type of a file, from what the browser says or else its extension; null if refused. */
export function documentType(mime: string, fileName: string): string | null {
  const m = ALIASES[mime.toLowerCase()] ?? mime.toLowerCase();
  if (DOCUMENT_TYPES[m]) return m;
  if (m && m !== 'application/octet-stream' && m !== 'binary/octet-stream') return null;
  const ext = fileName.toLowerCase().match(/\.([a-z0-9]+)$/)?.[1];
  if (!ext) return null;
  return Object.keys(DOCUMENT_TYPES).find((t) => DOCUMENT_TYPES[t].ext.includes(ext)) ?? null;
}

/** For `<input type=file accept=...>`. */
export const DOCUMENT_ACCEPT = [...Object.keys(DOCUMENT_TYPES), ...Object.values(DOCUMENT_TYPES).flatMap((t) => t.ext.map((e) => `.${e}`))].join(',');

/** A readable title from a file name: no extension, no underscores. */
export function titleFromFileName(name: string): string {
  const base = name.replace(/\.[a-z0-9]{1,5}$/i, '').replace(/[_]+/g, ' ').replace(/\s+/g, ' ').trim();
  return (base || name || 'Untitled document').slice(0, SOURCE_LIMITS.text.title);
}

/** A readable title from a link: its host and path, decoded. */
export function titleFromUrl(url: string): string {
  try {
    const u = new URL(url);
    let path = decodeURIComponent(u.pathname).replace(/\/+$/, '').replace(/[-_]+/g, ' ');
    if (path.length > 80) path = `${path.slice(0, 79)}…`;
    return `${u.hostname.replace(/^www\./, '')}${path}`.slice(0, SOURCE_LIMITS.text.title);
  } catch {
    return url.slice(0, SOURCE_LIMITS.text.title);
  }
}

// ---- Display --------------------------------------------------------------------------------

export function sourceTitle(s: Pick<SourceFields, 'title' | 'url'>): string {
  return s.title || (s.url ? titleFromUrl(s.url) : 'Untitled source');
}

/** "Arendt, Shklar and Walzer", "Arendt et al.". */
export function authorLine(authors: string[]): string {
  const last = (a: string) => (a.includes(',') ? a.split(',')[0].trim() : a.trim().split(/\s+/).at(-1) ?? a);
  if (!authors.length) return '';
  if (authors.length === 1) return authors[0];
  if (authors.length > 3) return `${last(authors[0])} et al.`;
  return `${authors.slice(0, -1).map(last).join(', ')} and ${last(authors.at(-1)!)}`;
}

/** One line under a title: authors, year, where it was published, pages. */
export function citationMeta(s: Pick<SourceFields, 'authors' | 'year' | 'publishedIn' | 'publisher' | 'pages'>): string {
  return [authorLine(s.authors), s.year == null ? '' : String(s.year), s.publishedIn || s.publisher, s.pages ? `pp. ${s.pages}` : '']
    .filter(Boolean).join(' · ');
}

/** The DOI as a link if there is one, else the link. */
export function sourceHref(s: Pick<SourceFields, 'doi' | 'url'>): string | null {
  const doi = cleanDoi(s.doi || '');
  if (DOI_RE.test(doi)) return `https://doi.org/${doi}`;
  return /^https?:\/\//i.test(s.url) ? s.url : null;
}

/** The words a search looks through. */
export function sourceHaystack(s: Pick<SourceFields, 'title' | 'authors' | 'publishedIn' | 'publisher' | 'doi' | 'isbn' | 'url' | 'tags'> & { note?: string }): string {
  return [s.title, ...s.authors, s.publishedIn, s.publisher, s.doi, s.isbn, s.url, ...s.tags, s.note ?? ''].join(' ').toLowerCase();
}
