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
import { inverseOf } from '@paperclip/core/undo';
import { t } from './i18n.ts';
import { client, unwrap, shareHeaders, ApiError, NetworkError, errorText, type Schemas } from '../server/client.ts';
import { load, save } from './storage.ts';

export type ProjectInfo = Schemas['ProjectHeaderDto'];

type Pending = { id: string; op: Op; at: string; by: Actor };
type Cached = { board: Board; version: number; pending: Pending[]; project: ProjectInfo };
/** The API types a board and an op as plain objects; core checks them and owns their shape. */
const entriesOf = (r: Schemas['OpsSinceDto']) => r.entries as LoggedOp[] | undefined;

/** Someone signed in with the board open, and the capsule they have open (lot 5). */
/** Who has the board open (lot 5); lot 30: an AI app at work on it too, with `app` set. */
export type PresencePerson = { id: string; name: string; capsuleId: string | null; view: 'board' | 'write'; app?: true };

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
  /** What undo and redo would do, or null when there is nothing (lot 6). */
  undo: string | null;
  redo: string | null;
};

/** One undo or redo step: the changes that reverse an action, and what the action was. */
type Step = { ops: Op[]; label: string };
/** Steps kept per tab. */
const UNDO_DEPTH = 100;

/** What a change did, for the undo and redo buttons' labels. */
export function describeOp(op: Op, board: Board): string {
  const capsule = (id: string) => board.capsules.find((c) => c.id === id)?.title ?? board.trash.find((c) => c.id === id)?.title ?? '';
  const topic = (id: string) => board.topics.find((x) => x.id === id)?.title ?? '';
  switch (op.op) {
    case 'addCapsule': return t('add “{title}”', { title: op.capsule.title ?? '' });
    case 'updateCapsule': return t('edit “{title}”', { title: capsule(op.id) });
    case 'moveCapsule': return t('move “{title}”', { title: capsule(op.id) });
    case 'deleteCapsule': return t('delete “{title}”', { title: capsule(op.id) });
    case 'restoreCapsule': return t('restore “{title}”', { title: capsule(op.id) });
    case 'addTopic': return t('add the topic “{title}”', { title: op.topic.title });
    case 'updateTopic': return t('edit the topic “{title}”', { title: topic(op.id) });
    case 'moveTopic': return t('move the topic “{title}”', { title: topic(op.id) });
    case 'deleteTopic': return t('delete the topic “{title}”', { title: topic(op.id) });
    case 'updateWriting': return t('change the writing settings');
  }
}

const BATCH = 50;
/** Refusals that hold the changes back instead of dropping them (lot 12). */
const HELD: ReadonlySet<string> = new Set(['WRITE_LIMIT', 'QUOTA_EXCEEDED', 'TERMS_NOT_ACCEPTED']);

export class ProjectSync {
  readonly projectId: string;
  private share: string | null;
  private actor: Actor | null;
  private serverBoard: Board | null = null;
  private version = 0;
  private pending: Pending[] = [];
  private snap: SyncSnapshot = {
    phase: 'loading', error: '', project: null, board: null, version: 0, pending: 0, save: 'idle', savedAt: null, live: false, presence: [],
    undo: null, redo: null,
  };
  /**
   * Undo and redo (lot 6): this tab's own changes, each kept as the changes core computes to
   * reverse it. The changes one action makes at once (in the same task) are one step.
   */
  private undoSteps: Step[] = [];
  private redoSteps: Step[] = [];
  private open: Step | null = null;
  /** While undoing or redoing: the reverses of what is applied, for the other stack. */
  private replay: Op[] | null = null;
  /** The live stream's id, from its `hello`, and what this tab has open (lot 5). */
  private connection: string | null = null;
  private focus: { capsuleId: string | null; view: 'board' | 'write' } = { capsuleId: null, view: 'board' };
  private listeners = new Set<() => void>();
  private chain: Promise<void> = Promise.resolve();
  private es: EventSource | null = null;
  private retryTimer: ReturnType<typeof setTimeout> | null = null;
  private retryDelay = 2000;
  /** The code that holds the changes back (lot 12), said once until a batch goes through. */
  private heldBy: string | null = null;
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
        else this.emit({ phase: 'error', error: t('You are offline and this project is not saved on this device yet.') });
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
    es.addEventListener('deleted', () => this.gone(t('This project was deleted by its owner.')));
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
    if (!this.snap.board || !this.actor) return t('This board is read-only.');
    if (!this.canEdit) return t('You can view this project but not change it.');
    const p: Pending = { id: newId('o'), op, at: new Date().toISOString(), by: this.actor };
    const before = this.snap.board;
    let after: Board;
    try {
      after = applyOp(before, op, { at: p.at, by: p.by });
    } catch (e) {
      return errorText(e);
    }
    this.remember(before, op, after);
    this.pending.push(p);
    this.persist();
    this.recompute();
    this.flush();
    return null;
  }

  flush() {
    return this.queue(() => this.sendPending());
  }

  private remember(before: Board, op: Op, after: Board) {
    const reverse = inverseOf(before, op, after);
    if (!reverse.length) return;
    // A later change is reversed first.
    if (this.replay) { this.replay.unshift(...reverse); return; }
    if (this.open) { this.open.ops.unshift(...reverse); return; }
    this.open = { ops: reverse, label: describeOp(op, before) };
    this.undoSteps = [...this.undoSteps, this.open].slice(-UNDO_DEPTH);
    this.redoSteps = [];
    queueMicrotask(() => { this.open = null; });
    this.emitSteps();
  }

  private emitSteps() {
    this.emit({ undo: this.undoSteps.at(-1)?.label ?? null, redo: this.redoSteps.at(-1)?.label ?? null });
  }

  /** Undoes this tab's last change. Returns an error sentence when it no longer applies. */
  undo(): string | null { return this.step('undo'); }
  redo(): string | null { return this.step('redo'); }

  private step(which: 'undo' | 'redo'): string | null {
    const from = which === 'undo' ? this.undoSteps : this.redoSteps;
    const step = from.at(-1);
    if (!step) return null;
    from.pop();
    this.open = null;
    this.replay = [];
    let error: string | null = null;
    for (const op of step.ops) {
      error = this.dispatch(op);
      if (error) break;
    }
    const reverse = this.replay;
    this.replay = null;
    // What did apply can be redone (or undone again); a step that applied nothing is dropped.
    if (reverse.length) {
      const next = { ops: reverse, label: step.label };
      if (which === 'undo') this.redoSteps = [...this.redoSteps, next].slice(-UNDO_DEPTH);
      else this.undoSteps = [...this.undoSteps, next].slice(-UNDO_DEPTH);
    }
    this.emitSteps();
    return error && (which === 'undo' ? t('Cannot undo: {reason}', { reason: error }) : t('Cannot redo: {reason}', { reason: error }));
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
          // No connection, or a database too busy to answer (lot 7): the changes wait and go again.
          const busy = e instanceof ApiError && e.code === 'DATABASE_BUSY';
          if (e instanceof NetworkError || busy) {
            this.emit({ save: busy ? 'saving' : 'offline' });
            this.scheduleRetry();
            return;
          }
          // Lot 12: refused for now, not for good: over the hour's writing, the owner's storage
          // full, or terms to accept. The changes stay, and go again when the server says.
          if (e instanceof ApiError && HELD.has(e.code ?? '')) {
            if (this.heldBy !== e.code) this.onNotice(t('Not saved yet, kept on this device: {reason}', { reason: e.message }));
            this.heldBy = e.code;
            this.emit({ save: 'error' });
            this.scheduleRetry((e.retryAfter ?? 60) * 1000);
            return;
          }
          if (e instanceof ApiError && (e.status === 403 || e.status === 404)) {
            this.pending = [];
            this.onNotice(t('Your changes were not saved: {reason}', { reason: e.message }));
            await this.reload();
            return;
          }
          // Refused as a whole (e.g. the board is full): drop it rather than retry forever.
          this.pending = this.pending.slice(batch.length);
          this.onNotice(t('Not saved: {reason}', { reason: errorText(e) }));
          this.emit({ save: 'error' });
          await this.reload();
          return;
        }
        for (const res of r.results) if (!res.ok && res.error) this.onNotice(t('Not saved: {reason}', { reason: res.error }));
        const sent = new Set(batch.map((b) => b.id));
        this.pending = this.pending.filter((p) => !sent.has(p.id));
        const entries = entriesOf(r);
        if (r.reset || !entries || !this.applyEntries(entries)) await this.reload();
        this.retryDelay = 2000;
        this.heldBy = null;
        this.persist();
        this.recompute();
      }
      if (this.snap.save !== 'offline') this.emit({ save: 'saved', savedAt: new Date().toISOString() });
  }

  /** Tries again after the backoff, or after `delay` when the server said how long. */
  private scheduleRetry(delay?: number) {
    if (this.retryTimer) return;
    this.retryTimer = setTimeout(() => {
      this.retryTimer = null;
      this.flush();
    }, delay ?? this.retryDelay);
    if (delay === undefined) this.retryDelay = Math.min(this.retryDelay * 2, 60_000);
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
