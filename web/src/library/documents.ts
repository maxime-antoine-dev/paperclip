// Files and links brought to a board (dropped, or picked with "Add documents"). Each one
// becomes a source in the library of the person who brought it, reusing one they already
// have, and a capsule that cites it.

import { capsuleKindFor, documentType, sourceTitle } from '@paperclip/core/sources';
import { LIMITS, newId } from '@paperclip/core/model';
import type { Op } from '@paperclip/core/ops';
import { addDocument, addSource } from '../server/library.ts';
import { errorText, NetworkError } from '../server/client.ts';
import { t } from '../lib/i18n.ts';

/** Why a file cannot become a document, or null if it can. */
export function documentProblem(file: File, limit: number | undefined): string | null {
  if (!documentType(file.type, file.name)) {
    return t('“{name}” cannot be stored. Use a PDF, an image, a Word or OpenDocument file, text, CSV, a spreadsheet, an EPUB or audio.', { name: file.name });
  }
  if (limit && file.size > limit) return t('“{name}” is larger than {mb} MB.', { name: file.name, mb: Math.round(limit / 1048576) });
  return null;
}

export type Brought = { files: File[]; links: string[] };

// A drag that starts on the page itself (a link or an image in a capsule) is not new material.
let dragFromPage = false;

/** Notes drags that start on the page, for `carriesItems`. Returns the cleanup. */
export function watchPageDrags(): () => void {
  const start = () => { dragFromPage = true; };
  const end = () => { dragFromPage = false; };
  window.addEventListener('dragstart', start);
  window.addEventListener('dragend', end);
  return () => { window.removeEventListener('dragstart', start); window.removeEventListener('dragend', end); };
}

const isTextField = (el: EventTarget | null) =>
  el instanceof HTMLElement && (el.isContentEditable || el.tagName === 'TEXTAREA' || (el.tagName === 'INPUT' && (el as HTMLInputElement).type !== 'file'));

/**
 * Whether a drag carries something a board can take: files, or links from outside the page.
 * A link dragged onto a text field is left to the browser, which types it in.
 */
export function carriesItems(dt: DataTransfer | null, target: EventTarget | null): boolean {
  if (!dt || dragFromPage) return false;
  const types = [...dt.types];
  if (types.includes('Files')) return true;
  return types.includes('text/uri-list') && !isTextField(target);
}

/** What was dropped: files, or else the links in it (from an address bar, a page or text). */
export function droppedItems(dt: DataTransfer): Brought {
  const files = [...dt.files];
  if (files.length) return { files, links: [] };
  const text = dt.getData('text/uri-list') || dt.getData('text/plain');
  const links = text.split(/\r?\n/).map((s) => s.trim()).filter((s) => !s.startsWith('#') && /^https?:\/\/\S+$/i.test(s));
  return { files: [], links: [...new Set(links)] };
}

export type BroughtResult = { added: number; reused: number; problems: string[] };

/**
 * Adds each file or link as a source (or reuses yours) and a capsule citing it in `topic`.
 * Items go one at a time, so a failure stops nothing but its own item; a lost connection
 * stops the rest, since each item needs the server.
 */
export async function addToBoard(items: Brought, opts: {
  topic: string;
  limit: number | undefined;
  dispatch: (op: Op) => string | null;
  progress: (done: number, total: number) => void;
}): Promise<BroughtResult> {
  const result: BroughtResult = { added: 0, reused: 0, problems: [] };
  const work: (() => Promise<{ source: Awaited<ReturnType<typeof addSource>>['source']; reused: boolean }>)[] = [];
  for (const file of items.files) {
    const problem = documentProblem(file, opts.limit);
    if (problem) result.problems.push(problem);
    else work.push(() => addDocument(file, {}, { reuse: true }));
  }
  for (const url of items.links) work.push(() => addSource({ url }, { reuse: true }));

  for (const [i, run] of work.entries()) {
    opts.progress(i, work.length);
    try {
      const { source, reused } = await run();
      const err = opts.dispatch({
        op: 'addCapsule',
        capsule: {
          id: newId('c'), topic: opts.topic, before: null, status: 'new',
          title: sourceTitle(source).slice(0, LIMITS.text.title), type: capsuleKindFor(source.kind), sourceId: source.id,
        },
      });
      if (err) { result.problems.push(err); continue; }
      result.added += 1;
      if (reused) result.reused += 1;
    } catch (e) {
      result.problems.push(errorText(e));
      if (e instanceof NetworkError) break;
    }
  }
  opts.progress(work.length, work.length);
  return result;
}
