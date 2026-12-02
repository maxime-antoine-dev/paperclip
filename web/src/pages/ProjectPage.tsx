import { useEffect, useMemo, useRef, useState, useSyncExternalStore } from 'react';
import { Link, useNavigate, useParams, useSearchParams } from 'react-router';
import { ArrowLeft, Check, CloudOff, Download, FilePlus, FolderInput, History, LayoutGrid, ListFilter, LogOut, MessageSquareQuote, MoreHorizontal, PenLine, Plus, Search, Share2, Sparkles, Trash2 } from 'lucide-react';
import { AppHeader } from '../components/AppHeader.tsx';
import { Avatar, Button, Dialog, Menu, MenuItem, Spinner, KindBadge, StatusSwatch, useToast } from '../components/ui.tsx';
import { useSession } from '../lib/session.tsx';
import { ProjectSync, type SyncSnapshot } from '../lib/sync.ts';
import { client, unwrap, errorText, type Schemas } from '../server/client.ts';
import { removeProject } from '../server/projects.ts';
import { keys, queryClient } from '../server/query-client.ts';
import { useLibrary, useProjectSources, type AnySource } from '../server/library.ts';
import { plural, when } from '../lib/format.ts';
import { addToBoard, carriesItems, documentProblem, droppedItems, watchPageDrags, type Brought } from '../library/documents.ts';
import { ImportDialog } from '../library/ImportDialog.tsx';
import { ChatPanel } from '../ai/ChatPanel.tsx';
import { BoardView } from '../board/Board.tsx';
import { CapsulePanel, type PanelState } from '../board/CapsulePanel.tsx';
import { ShareDialog } from '../board/ShareDialog.tsx';
import { TrashDialog } from '../board/TrashDialog.tsx';
import { ChartSourcesContext, type ChartSources } from '../charts/ChartThumb.tsx';
import { WriteView } from '../write/WriteView.tsx';
import { INBOX, KINDS, STATUSES, newId, sourceIdsOf, type Capsule, type KindId, type StatusId } from '@paperclip/core/model';
import { DOCUMENT_ACCEPT } from '@paperclip/core/sources';
import { ActivityDialog } from '../board/ActivityDialog.tsx';
import { CapsuleMarksContext, type CapsuleMarks } from '../board/marks.ts';
import { openCounts, useComments } from '../server/comments.ts';

export function ProjectRoute() {
  const { projectId } = useParams();
  return <ProjectView key={projectId} projectId={projectId!} share={null} />;
}

/** /s/<token>: signed-in people join and land on the project; others view it right here. */
export function SharedLinkPage() {
  const { token } = useParams();
  const { status } = useSession();
  const navigate = useNavigate();
  const [info, setInfo] = useState<Schemas['ShareLinkInfoDto'] | null>(null);
  const [error, setError] = useState('');

  useEffect(() => {
    if (status === 'loading') return;
    let cancelled = false;
    (async () => {
      try {
        const path = { params: { path: { token: token! } } };
        const r = await unwrap(client.GET('/api/share/{token}', path));
        if (cancelled) return;
        if (status === 'signed-in') {
          if (!r.memberRole) await unwrap(client.POST('/api/share/{token}/join', path));
          navigate(`/p/${r.project.id}`, { replace: true });
        } else setInfo(r);
      } catch (e) {
        if (!cancelled) setError(errorText(e));
      }
    })();
    return () => { cancelled = true; };
  }, [token, status, navigate]);

  if (error) return <><AppHeader /><div className="center"><h1>Link unavailable</h1><p className="muted">{error}</p><Link className="btn" to="/">Go to paperclip</Link></div></>;
  if (!info) return <div className="center"><Spinner /></div>;
  return <ProjectView projectId={info.project.id} share={token!} linkRole={info.role} />;
}

type Filters = { kinds: Set<KindId>; statuses: Set<StatusId>; marks: Set<'check' | 'ai' | 'optional' | 'mine'>; q: string };

function ProjectView({ projectId, share, linkRole }: { projectId: string; share: string | null; linkRole?: 'editor' | 'viewer' }) {
  const { me, config } = useSession();
  const toast = useToast();
  const navigate = useNavigate();
  const actor = me ? { kind: 'user' as const, id: me.id, name: me.name || me.email.split('@')[0] } : null;
  const sync = useMemo(() => new ProjectSync(projectId, { share, actor }), [projectId, share, me?.id]); // eslint-disable-line react-hooks/exhaustive-deps
  const snap = useSyncExternalStore(sync.subscribe, sync.getSnapshot);
  const [panel, setPanel] = useState<PanelState>(null);
  // The chat stays mounted once opened, so an answer keeps streaming while a capsule is open.
  const [chat, setChat] = useState<'closed' | 'open' | 'hidden'>('closed');
  const [chatDraft, setChatDraft] = useState<{ text: string; n: number } | null>(null);
  // The board, or the piece written from it (lot 4): kept in the address, so a link opens either.
  const [params, setParams] = useSearchParams();
  const view = params.get('view') === 'write' ? 'write' : 'board';
  const setView = (v: 'board' | 'write') => setParams((p) => { const n = new URLSearchParams(p); if (v === 'write') n.set('view', 'write'); else n.delete('view'); return n; }, { replace: true });
  const [filters, setFilters] = useState<Filters>({ kinds: new Set(), statuses: new Set(), marks: new Set(), q: '' });
  const [showFilters, setShowFilters] = useState(false);
  const [dialog, setDialog] = useState<null | 'share' | 'trash' | 'delete' | 'import' | 'activity'>(null);
  const [dropTopic, setDropTopic] = useState<string | null>(null);
  const [bringing, setBringing] = useState<{ done: number; total: number } | null>(null);
  const filePicker = useRef<HTMLInputElement>(null);
  const pickInto = useRef<string>(INBOX);

  // Sources: yours, and the ones the board cites (as its members see them).
  const library = useLibrary();
  const cited = useMemo(() => (snap.board ? sourceIdsOf(snap.board) : new Set<string>()), [snap.board]);
  const projectSources = useProjectSources(projectId, share, cited);
  const sources = useMemo(() => {
    const m = new Map<string, AnySource>();
    for (const s of projectSources.data ?? []) m.set(s.id, s);
    for (const s of library.data ?? []) m.set(s.id, s);
    return m;
  }, [projectSources.data, library.data]);
  // Charts on the cards read their data from your library, or else through the project.
  const chartSources = useMemo<ChartSources>(() => {
    const mine = new Set((library.data ?? []).map((s) => s.id));
    return { sources, via: (id) => (mine.has(id) ? null : { projectId, share }) };
  }, [sources, library.data, projectId, share]);

  useEffect(() => {
    sync.onNotice = (m) => toast(m);
    sync.onSources = () => {
      void queryClient.invalidateQueries({ queryKey: keys.projectSourcesOf(projectId) });
      void queryClient.invalidateQueries({ queryKey: keys.libraries });
    };
    sync.onComments = () => {
      void queryClient.invalidateQueries({ queryKey: keys.comments(projectId) });
      void queryClient.invalidateQueries({ queryKey: keys.activity(projectId) });
    };
    sync.start();
    return () => sync.stop();
  }, [sync, toast, projectId]);

  useEffect(() => {
    // A file dropped anywhere but on the board would make the browser open it, leaving the app.
    const guard = (e: DragEvent) => { if (carriesItems(e.dataTransfer, e.target)) e.preventDefault(); };
    const done = () => setDropTopic(null);
    const unwatch = watchPageDrags();
    window.addEventListener('dragover', guard);
    window.addEventListener('drop', guard);
    window.addEventListener('drop', done);
    return () => {
      unwatch();
      window.removeEventListener('dragover', guard);
      window.removeEventListener('drop', guard);
      window.removeEventListener('drop', done);
    };
  }, []);

  useEffect(() => {
    if (snap.project) document.title = `${snap.project.title} · paperclip`;
    return () => { document.title = 'paperclip'; };
  }, [snap.project?.title]); // eslint-disable-line react-hooks/exhaustive-deps

  useEffect(() => {
    // Queued changes survive a reload (kept on the device), but others only see them once sent.
    const warn = (e: BeforeUnloadEvent) => { if (sync.getSnapshot().pending) e.preventDefault(); };
    window.addEventListener('beforeunload', warn);
    return () => window.removeEventListener('beforeunload', warn);
  }, [sync]);

  const canEdit = sync.canEdit;
  const dispatch = (op: Parameters<ProjectSync['dispatch']>[0]) => sync.dispatch(op);

  // Lot 5: comments and presence. Everyone else on the board, and what each has open.
  const comments = useComments(projectId, share);
  const others = useMemo(() => snap.presence.filter((p) => p.id !== me?.id), [snap.presence, me?.id]);
  const marks = useMemo<CapsuleMarks>(() => {
    const here = new Map<string, string[]>();
    for (const p of others) if (p.capsuleId) here.set(p.capsuleId, [...(here.get(p.capsuleId) ?? []), p.name]);
    return { comments: openCounts(comments.data), here };
  }, [comments.data, others]);
  const focusId = panel && 'id' in panel ? panel.id : null;
  useEffect(() => sync.setFocus(focusId, view), [sync, focusId, view]);

  const matches = useMemo(() => {
    const words = filters.q.toLowerCase().split(/\s+/).filter(Boolean);
    return (c: Capsule) => {
      if (filters.kinds.size && !filters.kinds.has(c.type)) return false;
      if (filters.statuses.size && !filters.statuses.has(c.status)) return false;
      if (filters.marks.has('check') && !c.check) return false;
      if (filters.marks.has('ai') && c.aiRequest !== 'waiting') return false;
      if (filters.marks.has('optional') && !c.optional) return false;
      if (filters.marks.has('mine') && c.origin.id !== me?.id) return false;
      if (words.length) {
        const cites = c.sourceId ? sources.get(c.sourceId) : null;
        const hay = [c.title, c.detail, c.source, c.ref, c.next, c.check, c.locator ?? '', cites?.title ?? '', ...(cites?.authors ?? [])].join(' ').toLowerCase();
        if (!words.every((w) => hay.includes(w))) return false;
      }
      return true;
    };
  }, [filters, me?.id, sources]);

  if (snap.phase === 'loading') return <><AppHeader /><div className="center"><Spinner /></div></>;
  if (snap.phase === 'gone' || snap.phase === 'error' || !snap.board || !snap.project) {
    return (
      <>
        <AppHeader />
        <div className="center">
          <h1>{snap.phase === 'gone' ? 'Project unavailable' : 'Cannot open this project'}</h1>
          <p className="muted">{snap.error}</p>
          <Link className="btn" to="/">Back to your projects</Link>
        </div>
      </>
    );
  }

  const board = snap.board;
  const project = snap.project;
  const activeFilters = filters.kinds.size + filters.statuses.size + filters.marks.size;
  const shown = board.capsules.filter(matches).length;
  const toggle = <T,>(key: 'kinds' | 'statuses' | 'marks', v: T) => setFilters((f) => {
    const s = new Set(f[key] as Set<T>);
    if (s.has(v)) s.delete(v); else s.add(v);
    return { ...f, [key]: s };
  });

  // Files and links brought to the board become sources in your library and capsules citing them.
  const canBring = canEdit && Boolean(me);
  const topicAt = (el: EventTarget | null) => (el as HTMLElement | null)?.closest<HTMLElement>('[data-topic]')?.dataset.topic ?? INBOX;

  async function bring(items: Brought, topic: string) {
    if (!items.files.length && !items.links.length) { toast('Drop files, or links from a browser.'); return; }
    if (bringing) { toast('Wait for the documents being added to finish.'); return; }
    const limit = config?.limits?.document;
    setBringing({ done: 0, total: items.files.filter((f) => !documentProblem(f, limit)).length + items.links.length });
    const r = await addToBoard(items, {
      topic, limit, dispatch: (op) => sync.dispatch(op),
      progress: (done, total) => setBringing({ done, total }),
    });
    setBringing(null);
    if (r.added) toast(`Added ${plural(r.added, 'capsule')}${r.reused ? `, ${r.reused} citing sources you already had` : ''}.`);
    if (r.problems.length) toast(r.problems.length === 1 ? r.problems[0] : `${plural(r.problems.length, 'item')} could not be added. ${r.problems[0]}`);
  }

  const dropProps = {
    onDragOver: (e: React.DragEvent) => {
      if (!carriesItems(e.dataTransfer, e.target)) return;
      e.preventDefault();
      e.dataTransfer.dropEffect = canBring ? 'copy' : 'none';
      if (canBring) { const t = topicAt(e.target); if (t !== dropTopic) setDropTopic(t); }
    },
    onDragLeave: (e: React.DragEvent) => {
      // Dragging from outside the browser, Safari and Firefox often give no relatedTarget, even
      // between two capsules: only the pointer leaving the board then clears the highlight.
      const to = e.relatedTarget as Node | null;
      const r = e.currentTarget.getBoundingClientRect();
      const out = to ? !e.currentTarget.contains(to) : e.clientX <= r.left || e.clientX >= r.right || e.clientY <= r.top || e.clientY >= r.bottom;
      if (out) setDropTopic(null);
    },
    onDrop: (e: React.DragEvent) => {
      if (!carriesItems(e.dataTransfer, e.target)) return;
      e.preventDefault();
      setDropTopic(null);
      if (!canBring) { toast(me ? 'You can only view this board.' : 'Sign in to add documents.'); return; }
      void bring(droppedItems(e.dataTransfer), topicAt(e.target));
    },
  };
  const pickDocuments = (topic: string) => { pickInto.current = topic; filePicker.current?.click(); };

  async function remove() {
    try {
      await removeProject(projectId, project.role);
      navigate('/');
    } catch (e) { toast(errorText(e)); }
  }

  return (
    <ChartSourcesContext.Provider value={chartSources}>
    <CapsuleMarksContext.Provider value={marks}>
      <AppHeader actions={project.role === 'owner' && (
        <Button size="sm" onClick={() => setDialog('share')}><Share2 size={15} /> <span className="hide-sm">Share</span></Button>
      )}>
        {me && <Link to="/" className="icon-btn back-link" aria-label="All projects"><ArrowLeft size={18} /></Link>}
        <ProjectTitle title={project.title} canEdit={canEdit} onRename={(t) => sync.rename(t).catch((e) => toast(errorText(e)))} />
        <SaveState snap={snap} />
        {others.length > 0 && (
          <span className="presence" aria-label={`Also here: ${others.map((p) => p.name).join(', ')}`}>
            {others.slice(0, 5).map((p) => {
              const open = p.capsuleId ? board.capsules.find((c) => c.id === p.capsuleId)?.title : null;
              return <span key={p.id} title={`${p.name}: ${open ? `has “${open}” open` : p.view === 'write' ? 'writing' : 'on the board'}`}><Avatar name={p.name} size={26} /></span>;
            })}
          </span>
        )}
      </AppHeader>

      {share && !me && (
        <div className="banner">
          <span>{linkRole === 'editor' ? 'You can view this board. Sign in to edit it.' : 'You are viewing a shared board.'}</span>
          <Link className="btn btn--sm" to={`/signin?next=${encodeURIComponent(`/s/${share}`)}`}>Sign in</Link>
        </div>
      )}

      <div className="board-toolbar">
        <div className="board-toolbar__inner">
          <div className="segmented" role="group" aria-label="View">
            <button type="button" aria-pressed={view === 'board'} onClick={() => setView('board')} title="The board"><LayoutGrid size={16} /> <span className="hide-sm">Board</span></button>
            <button type="button" aria-pressed={view === 'write'} onClick={() => setView('write')} title="Write the piece from the board"><PenLine size={16} /> <span className="hide-sm">Write</span></button>
          </div>
          {view === 'board' && <>
          <label className="search">
            <Search size={16} aria-hidden="true" />
            <span className="visually-hidden">Search capsules</span>
            <input type="search" placeholder="Search" value={filters.q} onChange={(e) => setFilters((f) => ({ ...f, q: e.target.value }))} />
          </label>
          <Button onClick={() => setShowFilters((v) => !v)} aria-expanded={showFilters} className={activeFilters ? 'is-active' : ''}>
            <ListFilter size={16} /> <span className="hide-sm">Filters</span>{activeFilters ? ` (${activeFilters})` : ''}
          </Button>
          {(activeFilters > 0 || filters.q) && <span className="muted hide-sm">{shown} of {board.capsules.length}</span>}
          </>}
          {bringing && <span className="sync"><Spinner label="Adding documents" /> Adding {Math.min(bringing.done + 1, bringing.total)} of {bringing.total}…</span>}
          <div className="grow" />
          {me && !share && (
            <Button onClick={() => { setPanel(null); setChat((c) => (c === 'open' ? 'hidden' : 'open')); }} aria-pressed={chat === 'open'}
              className={chat === 'open' ? 'is-active' : ''} title="Ask your AI about this board">
              <Sparkles size={16} /> <span className="hide-sm">Ask AI</span>
            </Button>
          )}
          {canBring && view === 'board' && (
            <Button onClick={() => pickDocuments(INBOX)} disabled={Boolean(bringing)} title="Add files as sources, each with a capsule">
              <FilePlus size={16} /> <span className="hide-sm">Add documents</span>
            </Button>
          )}
          {canEdit && view === 'board' && (
            <Button className="hide-sm" onClick={() => {
              const id = newId('t');
              const err = sync.dispatch({ op: 'addTopic', topic: { id, title: 'New topic' } });
              if (err) toast(err); else setTimeout(() => document.querySelector(`[data-topic="${id}"]`)?.scrollIntoView({ behavior: 'smooth', block: 'center' }), 50);
            }}><FolderInput size={16} /> New topic</Button>
          )}
          {canEdit && view === 'board' && <Button variant="primary" className="hide-sm" onClick={() => setPanel({ mode: 'add', topic: 'inbox' })}><Plus size={16} /> New capsule</Button>}
          <Menu label="Project options" icon={<MoreHorizontal size={18} />}>
            {(close) => (
              <>
                {canEdit && <MenuItem onClick={() => { close(); const id = newId('t'); const err = sync.dispatch({ op: 'addTopic', topic: { id, title: 'New topic' } }); if (err) toast(err); }}><FolderInput size={16} /> New topic</MenuItem>}
                {canBring && !share && <MenuItem onClick={() => { close(); setDialog('import'); }}><MessageSquareQuote size={16} /> Import from a conversation</MenuItem>}
                <MenuItem onClick={() => { close(); setDialog('activity'); }}><History size={16} /> Activity</MenuItem>
                <MenuItem onClick={() => { close(); setDialog('trash'); }}><Trash2 size={16} /> Trash ({board.trash.length})</MenuItem>
                <MenuItem onClick={() => { close(); location.href = `/api/projects/${projectId}/export${share ? `?share=${encodeURIComponent(share)}` : ''}`; }}><Download size={16} /> Export as JSON</MenuItem>
                {me && project.role === 'owner' && <MenuItem onClick={() => { close(); setDialog('share'); }}><Share2 size={16} /> Share</MenuItem>}
                {me && !share && (
                  <>
                    <div className="menu__sep" />
                    <MenuItem danger onClick={() => { close(); setDialog('delete'); }}>
                      {project.role === 'owner' ? <><Trash2 size={16} /> Delete project</> : <><LogOut size={16} /> Leave project</>}
                    </MenuItem>
                  </>
                )}
              </>
            )}
          </Menu>
        </div>
        {showFilters && view === 'board' && (
          <div className="board-toolbar__inner filters">
            <div className="chips" role="group" aria-label="Kind">
              {KINDS.map((k) => (
                <button key={k.id} type="button" className="chip" aria-pressed={filters.kinds.has(k.id)} onClick={() => toggle('kinds', k.id)}>
                  <KindBadge kind={k.id} /> {k.label} <span className="chip__n">{board.capsules.filter((c) => c.type === k.id).length}</span>
                </button>
              ))}
            </div>
            <div className="chips" role="group" aria-label="Status">
              {STATUSES.map((s) => (
                <button key={s.id} type="button" className="chip" aria-pressed={filters.statuses.has(s.id)} onClick={() => toggle('statuses', s.id)}>
                  <StatusSwatch status={s.id} /> {s.label} <span className="chip__n">{board.capsules.filter((c) => c.status === s.id).length}</span>
                </button>
              ))}
            </div>
            <div className="chips" role="group" aria-label="Marks">
              <button type="button" className="chip" aria-pressed={filters.marks.has('check')} onClick={() => toggle('marks', 'check')}>
                <span className="mark mark--check">!</span> To check <span className="chip__n">{board.capsules.filter((c) => c.check).length}</span>
              </button>
              <button type="button" className="chip" aria-pressed={filters.marks.has('optional')} onClick={() => toggle('marks', 'optional')}>Optional</button>
              {me && <button type="button" className="chip" aria-pressed={filters.marks.has('mine')} onClick={() => toggle('marks', 'mine')}>Added by me</button>}
              {board.capsules.some((c) => c.aiRequest === 'waiting') && (
                <button type="button" className="chip" aria-pressed={filters.marks.has('ai')} onClick={() => toggle('marks', 'ai')}>
                  <span className="mark mark--ai" /> Waiting for AI
                </button>
              )}
              {activeFilters > 0 && <Button size="sm" variant="ghost" onClick={() => setFilters((f) => ({ ...f, kinds: new Set(), statuses: new Set(), marks: new Set() }))}>Clear</Button>}
            </div>
          </div>
        )}
      </div>

      {view === 'write' ? (
        <main className="write-page">
          <WriteView board={board} title={project.title} projectId={projectId} share={share} canEdit={canEdit}
            canAsk={canEdit && Boolean(me) && !share} member={Boolean(me) && !share}
            owner={project.role === 'owner'} boardVersion={snap.version} pending={snap.pending} dispatch={dispatch} sources={sources}
            onOpen={(id) => setPanel({ mode: 'view', id })}
            onChat={(text) => { setPanel(null); setChat('open'); setChatDraft((d) => ({ text, n: (d?.n ?? 0) + 1 })); }}
            onBoard={() => setView('board')} />
        </main>
      ) : (
        <main className="board" {...dropProps}>
          <BoardView board={board} canEdit={canEdit} openId={panel && 'id' in panel ? panel.id : null} matches={matches}
            onOpen={(id) => setPanel({ mode: 'view', id })} onAdd={(topic) => setPanel({ mode: 'add', topic })} dispatch={dispatch}
            dropTopic={dropTopic} onAddDocuments={canBring ? pickDocuments : undefined} />
        </main>
      )}
      <input ref={filePicker} type="file" multiple accept={DOCUMENT_ACCEPT} hidden
        onChange={(e) => { const files = [...(e.target.files ?? [])]; e.target.value = ''; if (files.length) void bring({ files, links: [] }, pickInto.current); }} />

      {canEdit && view === 'board' && (
        <button type="button" className="fab show-sm" aria-label="New capsule" onClick={() => setPanel({ mode: 'add', topic: 'inbox' })}><Plus size={24} /></button>
      )}

      {chat !== 'closed' && me && !share && (
        <ChatPanel projectId={projectId} canEdit={canEdit} hidden={chat === 'hidden' || panel !== null} onClose={() => setChat('hidden')} draft={chatDraft} />
      )}
      <CapsulePanel state={panel} setState={setPanel} board={board} projectId={projectId} share={share} canEdit={canEdit} dispatch={dispatch}
        sources={sources} library={library.data ?? []} signedIn={Boolean(me)} meId={me?.id ?? null} owner={project.role === 'owner'} />
      <ActivityDialog open={dialog === 'activity'} onClose={() => setDialog(null)} projectId={projectId} share={share}
        onOpenCapsule={(id) => setPanel({ mode: 'view', id })} exists={(id) => board.capsules.some((c) => c.id === id)} />
      {canBring && !share && (
        <ImportDialog open={dialog === 'import'} onClose={() => setDialog(null)} board={board}
          defaultTarget={{ kind: 'project', projectId, topicId: INBOX }} />
      )}
      {project.role === 'owner' && <ShareDialog open={dialog === 'share'} onClose={() => setDialog(null)} projectId={projectId} title={project.title} />}
      <TrashDialog open={dialog === 'trash'} onClose={() => setDialog(null)} board={board} canEdit={canEdit} dispatch={dispatch} />
      <Dialog open={dialog === 'delete'} onClose={() => setDialog(null)} title={project.role === 'owner' ? 'Delete this project?' : 'Leave this project?'}>
        <p>{project.role === 'owner'
          ? `“${project.title}” will disappear for you and everyone you shared it with. Export it first if you want a copy.`
          : `“${project.title}” will leave your list. The owner can invite you again.`}</p>
        <div className="row row--end">
          <Button onClick={() => setDialog(null)}>Cancel</Button>
          <Button variant="danger-solid" onClick={remove}>{project.role === 'owner' ? 'Delete' : 'Leave'}</Button>
        </div>
      </Dialog>
    </CapsuleMarksContext.Provider>
    </ChartSourcesContext.Provider>
  );
}

function ProjectTitle({ title, canEdit, onRename }: { title: string; canEdit: boolean; onRename: (t: string) => void }) {
  const [editing, setEditing] = useState(false);
  const [value, setValue] = useState(title);
  useEffect(() => setValue(title), [title]);
  if (!canEdit) return <h1 className="project-title">{title}</h1>;
  if (!editing) {
    return <h1 className="project-title"><button type="button" className="project-title__btn" title="Rename" onClick={() => setEditing(true)}>{title}</button></h1>;
  }
  const commit = () => {
    setEditing(false);
    const t = value.trim();
    if (t && t !== title) onRename(t); else setValue(title);
  };
  return (
    <input className="input project-title__input" aria-label="Project title" autoFocus value={value} maxLength={160}
      onChange={(e) => setValue(e.target.value)} onBlur={commit}
      onKeyDown={(e) => { if (e.key === 'Enter') commit(); if (e.key === 'Escape') { setValue(title); setEditing(false); } }} />
  );
}

function SaveState({ snap }: { snap: SyncSnapshot }) {
  if (snap.save === 'offline') {
    return <span className="sync sync--offline" title="Changes are kept on this device and sent when the connection is back."><CloudOff size={14} /> <span className="hide-sm">Offline{snap.pending ? ` · ${snap.pending} waiting` : ''}</span></span>;
  }
  if (snap.save === 'saving' || snap.pending) return <span className="sync"><Spinner label="Saving" /> <span className="hide-sm">Saving…</span></span>;
  if (snap.save === 'error') return <span className="sync sync--error">Not saved</span>;
  return (
    <span className="sync" title={snap.savedAt ? `Saved ${when(snap.savedAt)}` : 'Everything is saved'}>
      <Check size={14} /> <span className="hide-sm">Saved</span>
    </span>
  );
}
