// Keeps one project's board in step with the server.
//
// - A change shows at once: it is applied locally and queued (the queue survives reloads and
//   offline periods, it is kept on the device).
// - The queue is sent in order; the server applies each change, logs it with a version number
//   and answers with every logged change since our last version.
// - We replay that log on our copy of the server board, then re-apply what is still queued.
//   applyOp is deterministic, so every device ends with the board the server has.
// - The server announces new versions over server-sent events; other devices then pull the log.

import { applyOp, type LoggedOp, type Op } from '@paperclip/core/ops';
import { newId, type Actor, type Board } from '@paperclip/core/model';
import { client, unwrap, shareHeaders, ApiError, NetworkError, errorText, type Schemas } from '../server/client.ts';
import { load, save } from './storage.ts';

export type ProjectInfo = Schemas['ProjectHeaderDto'];

type Pending = { id: string; op: Op; at: string; by: Actor };
type Cached = { board: Board; version: number; pending: Pending[]; project: ProjectInfo };
/** The API types a board and an op as plain objects; core checks them and owns their shape. */
const entriesOf = (r: Schemas['OpsSinceDto']) => r.entries as LoggedOp[] | undefined;

/** Someone signed in with the board open, and the capsule they have open (lot 5). */
export type PresencePerson = { id: string; name: string; capsuleId: string | null; view: 'board' | 'write' };

export type SyncSnapshot = {
  phase: 'loading' | 'ready' | 'error' | 'gone';
  error: string;
  project: ProjectInfo | null;
  board: Board | null;
  version: number;
  /** Changes made here that the server has not confirmed yet. */
  pending: number;
  save: 'idle' | 'saving' | 'saved' | 'offline' | 'error';
  savedAt: string | null;
  live: boolean;
  /** Everyone signed in with the board open, you included (lot 5). */
  presence: PresencePerson[];
};

const BATCH = 50;

export class ProjectSync {
  readonly projectId: string;
  private share: string | null;
  private actor: Actor | null;
  private serverBoard: Board | null = null;
  private version = 0;
  private pending: Pending[] = [];
  private snap: SyncSnapshot = {
    phase: 'loading', error: '', project: null, board: null, version: 0, pending: 0, save: 'idle', savedAt: null, live: false, presence: [],
  };
  /** The live stream's id, from its `hello`, and what this tab has open (lot 5). */
  private connection: string | null = null;
  private focus: { capsuleId: string | null; view: 'board' | 'write' } = { capsuleId: null, view: 'board' };
  private listeners = new Set<() => void>();
  private chain: Promise<void> = Promise.resolve();
  private es: EventSource | null = null;
  private retryTimer: ReturnType<typeof setTimeout> | null = null;
  private retryDelay = 2000;
  private stopped = false;
  /** Called with a sentence when a change is refused or cannot be saved. */
  onNotice: (message: string) => void = () => {};
  /** Called when a source the board cites was edited, deleted, or got a new document. */
  onSources: () => void = () => {};
  /** Called when a comment was added, edited, resolved or deleted (lot 5). */
  onComments: () => void = () => {};

  constructor(projectId: string, opts: { share?: string | null; actor: Actor | null }) {
    this.projectId = projectId;
    this.share = opts.share ?? null;
    this.actor = opts.actor;
  }

  // ---- React binding -----------------------------------------------------------------------

  subscribe = (fn: () => void) => {
    this.listeners.add(fn);
    return () => { this.listeners.delete(fn); };
  };
  getSnapshot = () => this.snap;

  private emit(patch: Partial<SyncSnapshot>) {
    this.snap = { ...this.snap, ...patch };
    for (const fn of this.listeners) fn();
  }

  // ---- Lifecycle ---------------------------------------------------------------------------

  private get cacheKey() { return `paperclip:project:${this.projectId}`; }
  private get canCache() { return !this.share && this.actor !== null; }

  start() {
    // React (strict mode, fast refresh) may stop and start the same instance again.
    this.stopped = false;
    const cached = this.canCache ? load<Cached>(this.cacheKey) : null;
    if (cached?.board) {
      this.serverBoard = cached.board;
      this.version = cached.version;
      this.pending = cached.pending ?? [];
      this.emit({ phase: 'ready', project: cached.project });
      this.recompute();
    }
    this.queue(() => this.reload());
    this.connect();
    window.addEventListener('online', this.onOnline);
    document.addEventListener('visibilitychange', this.onVisible);
  }

  stop() {
    this.stopped = true;
    this.es?.close();
    if (this.retryTimer) clearTimeout(this.retryTimer);
    window.removeEventListener('online', this.onOnline);
    document.removeEventListener('visibilitychange', this.onVisible);
  }

  private onOnline = () => { this.retryDelay = 2000; this.flush(); this.pull(); };
  private onVisible = () => { if (document.visibilityState === 'visible') this.pull(); };

  private queue(fn: () => Promise<void>) {
    this.chain = this.chain.then(() => (this.stopped ? undefined : fn())).catch((e) => {
      console.error(e);
      this.onNotice(errorText(e));
    });
    return this.chain;
  }

  private persist() {
    if (!this.canCache || !this.serverBoard || !this.snap.project) return;
    save(this.cacheKey, { board: this.serverBoard, version: this.version, pending: this.pending, project: this.snap.project } satisfies Cached);
  }

  private recompute() {
    let b = this.serverBoard;
    if (b) {
      for (const p of this.pending) {
        try { b = applyOp(b, p.op, { at: p.at, by: p.by }); } catch { /* refused here; the server will say why */ }
      }
    }
    this.emit({ board: b, version: this.version, pending: this.pending.length });
  }

  private gone(message: string) {
    this.serverBoard = null;
    this.pending = [];
    if (this.canCache) save(this.cacheKey, undefined);
    this.es?.close();
    this.emit({ phase: 'gone', error: message, board: null, pending: 0 });
  }

  /** Loads the whole board from the server. */
  private async reload() {
    try {
      const r = await unwrap(client.GET('/api/projects/{id}', { params: { path: { id: this.projectId } }, headers: shareHeaders(this.share) }));
      this.serverBoard = r.board as Board;
      this.version = r.version;
      this.emit({ phase: 'ready', project: r.project, error: '' });
      this.recompute();
      this.persist();
      if (this.pending.length) this.flush();
    } catch (e) {
      if (e instanceof ApiError && (e.status === 404 || e.status === 403)) return this.gone(e.message);
      if (e instanceof NetworkError) {
        if (this.serverBoard) this.emit({ save: 'offline' });
        else this.emit({ phase: 'error', error: 'You are offline and this project is not saved on this device yet.' });
        return;
      }
      if (!this.serverBoard) this.emit({ phase: 'error', error: errorText(e) });
      else throw e;
    }
  }

  /** Replays logged changes on our copy of the server board. False if there is a gap. */
  private applyEntries(entries: LoggedOp[]): boolean {
    if (!this.serverBoard) return false;
    for (const e of entries) {
      if (e.version <= this.version) continue;
      if (e.version !== this.version + 1) return false;
      try {
        this.serverBoard = applyOp(this.serverBoard, e.op, { at: e.at, by: e.by });
      } catch {
        return false; // our copy drifted: reload it
      }
      this.version = e.version;
    }
    return true;
  }

  private connect() {
    if (this.stopped || typeof EventSource === 'undefined') return;
    const url = `/api/projects/${this.projectId}/events${this.share ? `?share=${encodeURIComponent(this.share)}` : ''}`;
    const es = new EventSource(url);
    this.es = es;
    es.onopen = () => this.emit({ live: true });
    es.onerror = () => this.emit({ live: false }); // EventSource reconnects by itself
    es.addEventListener('version', (ev) => {
      const v = JSON.parse((ev as MessageEvent).data).version as number;
      if (v > this.version) this.pull();
    });
    es.addEventListener('meta', () => this.queue(() => this.reload()));
    es.addEventListener('access', () => this.queue(() => this.reload()));
    es.addEventListener('deleted', () => this.gone('This project was deleted by its owner.'));
    es.addEventListener('sources', () => this.onSources());
    // Presence (lot 5): each new stream says its id; this tab then says what it has open.
    es.addEventListener('hello', (ev) => {
      this.connection = (JSON.parse((ev as MessageEvent).data) as { connection: string }).connection;
      if (this.focus.capsuleId || this.focus.view !== 'board') this.sendFocus();
    });
    es.addEventListener('presence', (ev) => this.emit({ presence: (JSON.parse((ev as MessageEvent).data) as { people: PresencePerson[] }).people }));
    es.addEventListener('comments', () => this.onComments());
  }

  /** Says which capsule this tab has open, and in which view, to everyone on the board. */
  setFocus(capsuleId: string | null, view: 'board' | 'write') {
    if (this.focus.capsuleId === capsuleId && this.focus.view === view) return;
    this.focus = { capsuleId, view };
    this.sendFocus();
  }

  private sendFocus() {
    if (!this.connection || !this.actor || this.stopped) return;
    // Presence is a courtesy: a failure (offline, a stream that just closed) changes nothing here.
    void client.PUT('/api/projects/{id}/presence', {
      params: { path: { id: this.projectId } }, headers: shareHeaders(this.share),
      body: { connection: this.connection, capsuleId: this.focus.capsuleId, view: this.focus.view },
    }).catch(() => undefined);
  }

  // ---- Changes -----------------------------------------------------------------------------

  get canEdit() {
    const role = this.snap.project?.role;
    return Boolean(this.actor) && (role === 'owner' || role === 'editor');
  }

  /** Applies a change on screen at once and queues it. Returns an error sentence if refused. */
  dispatch(op: Op): string | null {
    if (!this.snap.board || !this.actor) return 'This board is read-only.';
    if (!this.canEdit) return 'You can view this project but not change it.';
    const p: Pending = { id: newId('o'), op, at: new Date().toISOString(), by: this.actor };
    try {
      applyOp(this.snap.board, op, { at: p.at, by: p.by });
    } catch (e) {
      return errorText(e);
    }
    this.pending.push(p);
    this.persist();
    this.recompute();
    this.flush();
    return null;
  }

  flush() {
    return this.queue(() => this.sendPending());
  }

  /** Sends the queue in order. Runs inside the chain: never call queue() from here. */
  private async sendPending() {
      while (this.pending.length && this.serverBoard) {
        this.emit({ save: 'saving' });
        const batch = this.pending.slice(0, BATCH);
        let r: Schemas['AppliedOpsDto'];
        try {
          r = await unwrap(client.POST('/api/projects/{id}/ops', {
            params: { path: { id: this.projectId } },
            body: { since: this.version, ops: batch.map(({ id, op }) => ({ id, op: op as Record<string, unknown> })) },
          }));
        } catch (e) {
          if (e instanceof NetworkError) {
            this.emit({ save: 'offline' });
            this.scheduleRetry();
            return;
          }
          if (e instanceof ApiError && (e.status === 403 || e.status === 404)) {
            this.pending = [];
            this.onNotice(`Your changes were not saved: ${e.message}`);
            await this.reload();
            return;
          }
          // Refused as a whole (e.g. the board is full): drop it rather than retry forever.
          this.pending = this.pending.slice(batch.length);
          this.onNotice(`Not saved: ${errorText(e)}`);
          this.emit({ save: 'error' });
          await this.reload();
          return;
        }
        for (const res of r.results) if (!res.ok && res.error) this.onNotice(`Not saved: ${res.error}`);
        const sent = new Set(batch.map((b) => b.id));
        this.pending = this.pending.filter((p) => !sent.has(p.id));
        const entries = entriesOf(r);
        if (r.reset || !entries || !this.applyEntries(entries)) await this.reload();
        this.retryDelay = 2000;
        this.persist();
        this.recompute();
      }
      if (this.snap.save !== 'offline') this.emit({ save: 'saved', savedAt: new Date().toISOString() });
  }

  private scheduleRetry() {
    if (this.retryTimer) return;
    this.retryTimer = setTimeout(() => {
      this.retryTimer = null;
      this.flush();
    }, this.retryDelay);
    this.retryDelay = Math.min(this.retryDelay * 2, 60_000);
  }

  /** Fetches changes made elsewhere. */
  pull() {
    return this.queue(async () => {
      if (!this.serverBoard) return;
      if (this.pending.length) { await this.sendPending(); return; }
      try {
        const r = await unwrap(client.GET('/api/projects/{id}/ops', {
          params: { path: { id: this.projectId }, query: { since: this.version } }, headers: shareHeaders(this.share),
        }));
        const entries = entriesOf(r);
        if (r.reset || !entries || !this.applyEntries(entries)) await this.reload();
        else { this.persist(); this.recompute(); }
        if (this.snap.save === 'offline') this.emit({ save: 'saved' });
      } catch (e) {
        if (e instanceof NetworkError) this.emit({ save: 'offline' });
        else if (e instanceof ApiError && (e.status === 403 || e.status === 404)) this.gone(e.message);
        else throw e;
      }
    });
  }

  async rename(title: string) {
    await unwrap(client.PATCH('/api/projects/{id}', { params: { path: { id: this.projectId } }, body: { title } }));
    if (this.snap.project) this.emit({ project: { ...this.snap.project, title } });
    this.persist();
  }
}

/** The URL of a capsule image, or null when it was imported by name and not uploaded yet. */
export function imageUrl(ref: string, projectId: string, share: string | null): string | null {
  if (ref.startsWith('file:')) {
    const id = encodeURIComponent(ref.slice(5));
    return `/api/projects/${projectId}/files/${id}${share ? `?share=${encodeURIComponent(share)}` : ''}`;
  }
  if (/^https:\/\//i.test(ref)) return ref;
  return null;
}
