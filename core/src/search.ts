// Finding capsules by words and tags (lot 6): the board's search box and the search across
// projects read a query the same way.

import type { Capsule } from './model.ts';

/** Lower case, without accents: "Éléments" and "elements" find each other. No locale involved. */
const fold = (s: string) => s.normalize('NFD').replace(/\p{M}/gu, '').toLowerCase();

/** Words to find anywhere, and `#tags` the capsule must carry (in any case, with or without accents). */
export type Query = { words: string[]; tags: string[] };

export function parseQuery(q: string): Query {
  const words: string[] = [];
  const tags: string[] = [];
  for (const w of fold(q).split(/\s+/).filter(Boolean)) {
    if (w.startsWith('#') && w.length > 1) tags.push(w.slice(1));
    else words.push(w);
  }
  return { words, tags };
}

export const isEmptyQuery = (q: Query) => !q.words.length && !q.tags.length;

/** The text a capsule is found by: its fields and tags, plus `extra` (its source's title, say). */
export function capsuleHaystack(c: Capsule, extra: readonly string[] = []): string {
  return fold([c.title, c.detail, c.source, c.ref, c.next, c.check, c.locator ?? '', c.text ?? '', c.date ?? '', ...(c.tags ?? []), ...extra].join(' '));
}

/**
 * Whether a capsule matches: every word somewhere in it, and every `#tag` among its tags. A
 * tag in the query matches a tag that starts with it, so `#lyon` finds "Lyon 2024" too.
 */
export function capsuleMatches(c: Capsule, q: Query, extra: readonly string[] = []): boolean {
  if (q.tags.length) {
    const tags = (c.tags ?? []).map(fold);
    if (!q.tags.every((want) => tags.some((t) => t.startsWith(want)))) return false;
  }
  if (!q.words.length) return true;
  const hay = capsuleHaystack(c, extra);
  return q.words.every((w) => hay.includes(w));
}
