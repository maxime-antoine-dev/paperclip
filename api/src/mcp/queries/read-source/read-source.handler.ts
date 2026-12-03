import { type IQueryHandler, QueryHandler } from '@nestjs/cqrs';
import { authorLine, sourceTitle } from '@paperclip/core/sources';
import { ApiError } from '../../../common/api-error';
import { ProjectAccessService } from '../../../projects/project-access.service';
import { sourceOf, SourceLibraryService } from '../../../sources/source-library.service';
import { markedWords } from '../../../sources/text/source-text.types';
import { SourceTextService } from '../../../sources/text/source-text.service';
import type { TextUnit } from '../../../sources/text/read-text';
import { ReadSourceQuery } from './read-source.query';

/** Characters of text answered at once: about twenty pages of a book. */
const MAX_CHARS = 40_000;
/** Pages asked for at once. */
const MAX_PAGES = 30;

const UNIT_WORD: Record<TextUnit, string> = { page: 'p.', part: 'part', chapter: 'chapter' };
const UNIT_PLURAL: Record<TextUnit, string> = { page: 'pages', part: 'parts', chapter: 'chapters' };

/** "12", "12-14", "3, 7-8": the page numbers asked for, in order, within the document. */
export function pageList(spec: string, count: number): number[] {
  const out: number[] = [];
  for (const part of spec.split(',')) {
    const m = /^\s*(\d+)\s*(?:[-–]\s*(\d+))?\s*$/.exec(part);
    if (!m) throw new ApiError('INVALID_REQUEST', 'Give pages as "12", "12-14" or "3, 7-8".');
    const from = Number(m[1]);
    const to = m[2] ? Number(m[2]) : from;
    for (let p = Math.max(1, from); p <= Math.min(to, count) && out.length < MAX_PAGES; p += 1) if (!out.includes(p)) out.push(p);
  }
  return out;
}

@QueryHandler(ReadSourceQuery)
export class ReadSourceHandler implements IQueryHandler<ReadSourceQuery, string> {
  constructor(
    private readonly library: SourceLibraryService,
    private readonly texts: SourceTextService,
    private readonly access: ProjectAccessService,
  ) {}

  async execute({ user, sourceId, projectId, pages, find }: ReadSourceQuery): Promise<string> {
    const row = await this.library.get(sourceId);
    const own = !!row && row.ownerId === user.id;
    let visible = own;
    if (row && !own && projectId) {
      await this.access.check(projectId, { user, shareToken: null }, 'viewer');
      visible = await this.library.citedBy(projectId, sourceId);
    }
    if (!row || !visible) throw new ApiError('NOT_FOUND', 'That source is not in your library: find it with search_library, and use its id. A source another member added is read with the projectId of a project citing it.');
    const s = sourceOf(row);
    const head = [
      `“${sourceTitle(s)}” (${s.kind}, source ${s.id})${s.authors.length ? `, by ${authorLine(s.authors)}` : ''}${s.year != null ? `, ${s.year}` : ''}.`,
      [s.publishedIn, s.publisher, s.doi && `doi ${s.doi}`, s.isbn && `ISBN ${s.isbn}`, s.url].filter(Boolean).join(' · '),
      // The note is its owner's own: never shown to another member's app.
      own && s.note ? `The person's note: ${s.note}` : '',
    ].filter(Boolean);
    const text = await this.texts.view(row);
    if (text.status !== 'ok') {
      const why = text.status === 'none' ? 'It has no document attached, so there is no text to read.' : `Its document's text cannot be read: ${text.reason}`;
      return `${head.join('\n')}\n\n${why}`;
    }
    const doc = (await this.texts.pages(row))!;
    const word = UNIT_WORD[doc.unit];
    head.push(`Its document has ${doc.pages.length} ${UNIT_PLURAL[doc.unit]} of text. To cite one on a capsule, give the capsule the locator "${word} N".`);

    if (find?.trim()) {
      const hits = await this.texts.search(row.ownerId, find, { sourceId: row.id, limit: 20, perSource: 20 });
      if (!hits.length) return `${head.join('\n')}\n\nNo ${doc.unit} holds every word of “${find.trim()}”.`;
      const lines = hits.sort((a, b) => a.page - b.page).map((h) => `- ${word} ${h.page}: ${markedWords(h.passage)}`);
      return `${head.join('\n')}\n\nWhere “${find.trim()}” is (the words found between « and »):\n${lines.join('\n')}\n\nRead a whole ${doc.unit} with pages.`;
    }

    const wanted = pages?.trim() ? pageList(pages, doc.pages.length) : doc.pages.map((_, i) => i + 1).slice(0, MAX_PAGES);
    if (!wanted.length) return `${head.join('\n')}\n\nThere is no such ${doc.unit}: it has ${doc.pages.length}.`;
    const out: string[] = [];
    let chars = 0;
    let last = 0;
    for (const p of wanted) {
      const body = doc.pages[p - 1];
      if (out.length && chars + body.length > MAX_CHARS) break;
      out.push(`--- ${word} ${p} ---\n${body.slice(0, MAX_CHARS)}`);
      chars += body.length;
      last = p;
    }
    const rest = wanted.filter((p) => p > last);
    const more = rest.length || (!pages?.trim() && doc.pages.length > last)
      ? `\n\n(Read up to ${word} ${last} of ${doc.pages.length}. Ask for more with pages, or find passages with find.)` : '';
    return `${head.join('\n')}\n\n${out.join('\n\n')}${more}`;
  }
}
