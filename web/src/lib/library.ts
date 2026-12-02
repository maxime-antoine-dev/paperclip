// Your source library in the browser (lot 2). Loaded once per account, kept on the device so
// the library and the source pickers open offline, and shared by every page that needs it.
// Changing a source needs a connection: unlike capsules, sources are not queued offline.

import { useEffect, useSyncExternalStore } from 'react';
import type { LibrarySource, ProjectSource, Source, SourceFields } from '@paperclip/core/sources';
import { client, unwrap, formBody, errorText, NetworkError } from '../server/client.ts';
import { load, save } from './storage.ts';
import { useSession } from './session.tsx';

type Snapshot = { sources: LibrarySource[] | null; error: string; offline: boolean };

const KEY = 'paperclip:library';

class LibraryStore {
  private owner: string | null = null;
  private snap: Snapshot = { sources: null, error: '', offline: false };
  private listeners = new Set<() => void>();
  private loading: Promise<void> | null = null;

  subscribe = (fn: () => void) => {
    this.listeners.add(fn);
    return () => { this.listeners.delete(fn); };
  };
  getSnapshot = () => this.snap;

  private emit(patch: Partial<Snapshot>) {
    this.snap = { ...this.snap, ...patch };
    if (this.owner && this.snap.sources) save(KEY, { owner: this.owner, sources: this.snap.sources });
    for (const fn of this.listeners) fn();
  }

  /** Switches to an account's library, from the device first, then from the server. */
  use(owner: string | null) {
    if (owner === this.owner) return;
    this.owner = owner;
    const cached = owner ? load<{ owner: string; sources: LibrarySource[] }>(KEY) : null;
    this.snap = { sources: cached?.owner === owner ? cached.sources : null, error: '', offline: false };
    for (const fn of this.listeners) fn();
    if (owner) this.refresh();
  }

  refresh(): Promise<void> {
    if (!this.owner) return Promise.resolve();
    const owner = this.owner;
    this.loading ??= unwrap(client.GET('/api/sources'))
      .then((r) => { if (this.owner === owner) this.emit({ sources: r.sources, error: '', offline: false }); })
      .catch((e) => {
        if (this.owner !== owner) return;
        if (e instanceof NetworkError) this.emit({ offline: true });
        else this.emit({ error: errorText(e) });
      })
      .finally(() => { this.loading = null; });
    return this.loading;
  }

  /** Puts a source the server just returned in place, keeping the projects already known. */
  upsert(s: Source) {
    const list = this.snap.sources ?? [];
    const old = list.find((x) => x.id === s.id);
    const next: LibrarySource = { ...s, projects: old?.projects ?? [] };
    this.emit({ sources: old ? list.map((x) => (x.id === s.id ? next : x)) : [next, ...list] });
  }

  remove(id: string) {
    this.emit({ sources: (this.snap.sources ?? []).filter((x) => x.id !== id) });
  }
}

export const library = new LibraryStore();

/** The signed-in person's library. Loads it on first use. */
export function useLibrary(): Snapshot & { refresh: () => Promise<void> } {
  const { me } = useSession();
  useEffect(() => { library.use(me?.id ?? null); }, [me?.id]);
  const snap = useSyncExternalStore(library.subscribe, library.getSnapshot);
  return { ...snap, refresh: () => library.refresh() };
}

// ---- Changes (online only) -----------------------------------------------------------------

type Saved = { source: Source; reused: boolean };

/** Adds a source. With `reuse`, a source you already have comes back instead of a copy. */
export async function addSource(fields: Partial<SourceFields>, opts: { reuse?: boolean } = {}): Promise<Saved> {
  const r = await unwrap(client.POST('/api/sources', { body: { source: fields, reuse: Boolean(opts.reuse) } }));
  library.upsert(r.source);
  return r;
}

/** Adds a source holding a document. The title comes from the file name unless given. */
export async function addDocument(file: File, fields: Partial<SourceFields> = {}, opts: { reuse?: boolean } = {}): Promise<Saved> {
  const form = new FormData();
  form.append('file', file);
  if (Object.keys(fields).length) form.append('source', JSON.stringify(fields));
  if (opts.reuse) form.append('reuse', 'true');
  const r = await unwrap(client.POST('/api/sources', { body: formBody(form) }));
  library.upsert(r.source);
  return r;
}

export async function updateSource(id: string, patch: Partial<SourceFields>): Promise<Source> {
  const r = await unwrap(client.PATCH('/api/sources/{sid}', { params: { path: { sid: id } }, body: patch }));
  library.upsert(r.source);
  return r.source;
}

export async function deleteSource(id: string) {
  await unwrap(client.DELETE('/api/sources/{sid}', { params: { path: { sid: id } } }));
  library.remove(id);
}

export async function replaceDocument(id: string, file: File): Promise<Source> {
  const form = new FormData();
  form.append('file', file);
  const r = await unwrap(client.PUT('/api/sources/{sid}/file', { params: { path: { sid: id } }, body: formBody(form) }));
  library.upsert(r.source);
  return r.source;
}

export async function removeDocument(id: string): Promise<Source> {
  const r = await unwrap(client.DELETE('/api/sources/{sid}/file', { params: { path: { sid: id } } }));
  library.upsert(r.source);
  return r.source;
}

/**
 * Where to open a source's document: through the project when reading a shared board (so
 * people in the project can open it), or from your own library.
 */
export function documentUrl(sourceId: string, via: { projectId: string; share: string | null } | null): string {
  const id = encodeURIComponent(sourceId);
  if (!via) return `/api/sources/${id}/file`;
  return `/api/projects/${via.projectId}/sources/${id}/file${via.share ? `?share=${encodeURIComponent(via.share)}` : ''}`;
}

export type AnySource = LibrarySource | ProjectSource;
