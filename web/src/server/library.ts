// Your source library (lot 2), and the sources a project cites. The library is kept on the
// device, so it and the source pickers open offline. Changing a source needs a connection:
// unlike capsules, sources are not queued offline.

import { keepPreviousData, useQuery } from '@tanstack/react-query';
import type { LibrarySource, ProjectSource, Source, SourceFields } from '@paperclip/core/sources';
import { client, unwrap, formBody, shareHeaders, type Schemas } from './client.ts';
import { keys, queryClient } from './query-client.ts';
import { load, save } from '../lib/storage.ts';
import { useSession } from '../lib/session.tsx';

const CACHE = 'paperclip:library';
type Cached = { owner: string; sources: LibrarySource[] };

/** The signed-in person's library: the copy on the device first, then the server's. */
export function useLibrary() {
  const { me } = useSession();
  const owner = me?.id ?? '';
  return useQuery({
    queryKey: keys.library(owner),
    enabled: owner !== '',
    queryFn: async () => {
      const r = await unwrap(client.GET('/api/sources'));
      save(CACHE, { owner, sources: r.sources } satisfies Cached);
      return r.sources as LibrarySource[];
    },
    initialData: () => {
      const cached = load<Cached>(CACHE);
      return cached?.owner === owner ? cached.sources : undefined;
    },
    initialDataUpdatedAt: 0,
  });
}

/** Applies a change to the library in memory and on the device, or refetches it if not loaded. */
function changeLibrary(fn: (list: LibrarySource[]) => LibrarySource[]) {
  const loaded = queryClient.getQueriesData<LibrarySource[]>({ queryKey: keys.libraries });
  if (!loaded.some(([, list]) => list)) {
    void queryClient.invalidateQueries({ queryKey: keys.libraries });
    return;
  }
  for (const [key, list] of loaded) {
    if (!list) continue;
    const next = fn(list);
    queryClient.setQueryData(key, next);
    save(CACHE, { owner: String(key[1]), sources: next } satisfies Cached);
  }
}

/** Puts a source the server just returned in place, keeping the projects already known. */
function upsert(s: Source) {
  changeLibrary((list) => {
    const old = list.find((x) => x.id === s.id);
    const next: LibrarySource = { ...s, projects: old?.projects ?? [] };
    return old ? list.map((x) => (x.id === s.id ? next : x)) : [next, ...list];
  });
  // Boards that cite it hear about the change from the server; this tab refreshes its own.
  void queryClient.invalidateQueries({ queryKey: ['project-sources'] });
}

export type Saved = { source: Source; reused: boolean };

/** Adds a source. With `reuse`, a source you already have comes back instead of a copy. */
export async function addSource(fields: Partial<SourceFields>, opts: { reuse?: boolean } = {}): Promise<Saved> {
  const r = await unwrap(client.POST('/api/sources', { body: { source: fields, reuse: Boolean(opts.reuse) } }));
  upsert(r.source);
  return r;
}

/** Adds a source holding a document. The title comes from the file name unless given. */
export async function addDocument(file: File, fields: Partial<SourceFields> = {}, opts: { reuse?: boolean } = {}): Promise<Saved> {
  const form = new FormData();
  form.append('file', file);
  if (Object.keys(fields).length) form.append('source', JSON.stringify(fields));
  if (opts.reuse) form.append('reuse', 'true');
  const r = await unwrap(client.POST('/api/sources', { body: formBody(form) }));
  upsert(r.source);
  return r;
}

export async function updateSource(id: string, patch: Partial<SourceFields>): Promise<Source> {
  const r = await unwrap(client.PATCH('/api/sources/{sid}', { params: { path: { sid: id } }, body: patch }));
  upsert(r.source);
  return r.source;
}

export async function deleteSource(id: string) {
  await unwrap(client.DELETE('/api/sources/{sid}', { params: { path: { sid: id } } }));
  changeLibrary((list) => list.filter((x) => x.id !== id));
  void queryClient.invalidateQueries({ queryKey: ['project-sources'] });
}

export async function replaceDocument(id: string, file: File): Promise<Source> {
  const form = new FormData();
  form.append('file', file);
  const r = await unwrap(client.PUT('/api/sources/{sid}/file', { params: { path: { sid: id } }, body: formBody(form) }));
  upsert(r.source);
  return r.source;
}

export async function removeDocument(id: string): Promise<Source> {
  const r = await unwrap(client.DELETE('/api/sources/{sid}/file', { params: { path: { sid: id } } }));
  upsert(r.source);
  return r.source;
}

/** After an import: the library and the project list both changed. */
export function libraryImported() {
  void queryClient.invalidateQueries({ queryKey: keys.libraries });
  void queryClient.invalidateQueries({ queryKey: keys.projects });
}

/**
 * The sources a project's capsules cite, as its members see them (no owner's notes). `cited`
 * is the set of ids on the board: when a capsule starts citing a new one, this refetches.
 */
export function useProjectSources(projectId: string, share: string | null, cited: Set<string>) {
  const ids = [...cited].sort().join(',');
  return useQuery({
    queryKey: keys.projectSources(projectId, ids),
    enabled: ids !== '',
    queryFn: async () => {
      const r = await unwrap(client.GET('/api/projects/{id}/sources', { params: { path: { id: projectId } }, headers: shareHeaders(share) }));
      return r.sources as ProjectSource[];
    },
    placeholderData: keepPreviousData,
  });
}

/**
 * Where to open a source's document: through the project when reading a board (so people in
 * the project can open it), or from your own library.
 */
export function documentUrl(sourceId: string, via: { projectId: string; share: string | null } | null): string {
  const id = encodeURIComponent(sourceId);
  if (!via) return `/api/sources/${id}/file`;
  return `/api/projects/${encodeURIComponent(via.projectId)}/sources/${id}/file${via.share ? `?share=${encodeURIComponent(via.share)}` : ''}`;
}

export const exportLibraryUrl = (ids?: string[]) => `/api/sources/export${ids?.length ? `?ids=${ids.map(encodeURIComponent).join(',')}` : ''}`;

/** A source as a board shows it: either yours (from the library) or one its project cites. */
export type AnySource = LibrarySource | ProjectSource;

// ---- Lot 33: the text of documents -----------------------------------------------------------

export type SourceText = Schemas['SourceTextDto'];
export type TextHit = Schemas['TextHitDto'];

/**
 * Where the text of one of your sources' document stands. While it is being read (just
 * stored), asked again every few seconds; `stamp` (the document's name and size) asks again
 * when the document changes.
 */
export function useSourceText(sourceId: string, stamp: string) {
  return useQuery({
    queryKey: [...keys.sourceText(sourceId), stamp],
    queryFn: () => unwrap(client.GET('/api/sources/{sid}/text', { params: { path: { sid: sourceId } } })),
    refetchInterval: (q) => (q.state.data?.status === 'reading' && q.state.dataUpdateCount < 40 ? 3000 : false),
  });
}

/** Reads a document's text now (one stored before lot 33). */
export async function readSourceText(sourceId: string) {
  const r = await unwrap(client.POST('/api/sources/{sid}/text', { params: { path: { sid: sourceId } } }));
  await queryClient.invalidateQueries({ queryKey: keys.sourceText(sourceId) });
  return r;
}

/** Passages of your documents holding every word of `q` (3 characters at least), one per source. */
export function useTextSearch(q: string) {
  const { me } = useSession();
  const query = q.trim();
  return useQuery({
    queryKey: keys.textSearch(me?.id ?? '', query),
    enabled: Boolean(me) && query.length >= 3,
    staleTime: 30_000,
    placeholderData: keepPreviousData,
    queryFn: async () => (await unwrap(client.GET('/api/sources/text-search', { params: { query: { q: query } } }))).hits,
  });
}
