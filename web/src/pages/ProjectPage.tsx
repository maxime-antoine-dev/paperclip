import { useEffect, useMemo, useRef, useState, useSyncExternalStore } from 'react';
import { Link, useNavigate, useParams, useSearchParams } from 'react-router';
import {
  ArrowLeft, CalendarDays, Check, CloudOff, Download, FilePlus, FolderInput, History, LayoutGrid, List, ListFilter, LogOut, MessageSquareQuote,
  MoreHorizontal, PenLine, Plus, Redo2, Search, Share2, Sparkles, Table2, Trash2, Undo2,
} from 'lucide-react';
import { AppHeader } from '../components/AppHeader.tsx';
import { Avatar, Button, Dialog, Menu, MenuItem, Spinner, KindBadge, StatusSwatch, useToast } from '../components/ui.tsx';
import { useSession } from '../lib/session.tsx';
import { ProjectSync, type SyncSnapshot } from '../lib/sync.ts';
import { client, unwrap, errorText, type Schemas } from '../server/client.ts';
import { removeProject } from '../server/projects.ts';
import { keys, queryClient } from '../server/query-client.ts';
import { useLibrary, useProjectSources, type AnySource } from '../server/library.ts';
import { when } from '../lib/format.ts';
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
import { ListView, TableView, TimelineView } from '../board/Views.tsx';
import { capsuleMatches, isEmptyQuery, parseQuery } from '@paperclip/core/search';
import { t, tn } from '../lib/i18n.ts';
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

  if (error) return <><AppHeader /><div className="center"><h1>{t('Link unavailable')}</h1><p className="muted">{error}</p><Link className="btn" to="/">{t('Go to paperclip')}</Link></div></>;
  if (!info) return <div className="center"><Spinner /></div>;
  return <ProjectView projectId={info.project.id} share={token!} linkRole={info.role} />;
}

type Filters = { kinds: Set<KindId>; statuses: Set<StatusId>; tags: Set<string>; marks: Set<'check' | 'ai' | 'optional' | 'mine'>; q: string };

/** The views of a project (lot 6 added list, table and timeline), kept in the address. */
const VIEWS = ['board', 'list', 'table', 'timeline', 'write'] as const;
type View = (typeof VIEWS)[number];

/** Whether a key press is typing, which keeps the browser's own undo. */
const typing = (el: EventTarget | null) => el instanceof HTMLElement && (el.isContentEditable || /^(INPUT|TEXTAREA|SELECT)$/.test(el.tagName));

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
  const view: View = VIEWS.find((v) => v === params.get('view')) ?? 'board';
  const setView = (v: View) => setParams((p) => { const n = new URLSearchParams(p); if (v !== 'board') n.set('view', v); else n.delete('view'); return n; }, { replace: true });
  const [filters, setFilters] = useState<Filters>({ kinds: new Set(), statuses: new Set(), tags: new Set(), marks: new Set(), q: '' });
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
  useEffect(() => sync.setFocus(focusId, view === 'write' ? 'write' : 'board'), [sync, focusId, view]);

  // A link to a capsule (from the search across projects, lot 6) opens it once the board is here.
  const linked = params.get('capsule');
  useEffect(() => {
    if (!linked || !snap.board) return;
    if (snap.board.capsules.some((c) => c.id === linked)) setPanel({ mode: 'view', id: linked });
    setParams((p) => { const n = new URLSearchParams(p); n.delete('capsule'); return n; }, { replace: true });
  }, [linked, snap.board, setParams]);

  // Undo and redo (lot 6): this tab's own changes. Typing keeps the browser's own undo.
  const undo = (which: 'undo' | 'redo') => { const err = which === 'undo' ? sync.undo() : sync.redo(); if (err) toast(err); };
  useEffect(() => {
    const onKey = (e: KeyboardEvent) => {
      if (!(e.metaKey || e.ctrlKey) || e.altKey || typing(e.target) || !sync.canEdit) return;
      // Not under a dialog, nor while a capsule's form is open: undoing behind a draft would
      // let saving the draft write over what was undone.
      if (document.querySelector('dialog[open], form.panel__inner')) return;
      const k = e.key.toLowerCase();
      if (k === 'z' || (k === 'y' && !e.metaKey)) {
        e.preventDefault();
        const err = k === 'y' || e.shiftKey ? sync.redo() : sync.undo();
        if (err) toast(err);
      }
    };
    window.addEventListener('keydown', onKey);
    return () => window.removeEventListener('keydown', onKey);
  }, [sync, toast]);

  const sourceTitle = useMemo(() => (c: Capsule) => (c.sourceId ? sources.get(c.sourceId)?.title ?? '' : c.source), [sources]);
  const matches = useMemo(() => {
    const query = parseQuery(filters.q);
    return (c: Capsule) => {
      if (filters.kinds.size && !filters.kinds.has(c.type)) return false;
      if (filters.statuses.size && !filters.statuses.has(c.status)) return false;
      if (filters.tags.size && !c.tags?.some((tag) => filters.tags.has(tag.toLowerCase()))) return false;
      if (filters.marks.has('check') && !c.check) return false;
      if (filters.marks.has('ai') && c.aiRequest !== 'waiting') return false;
      if (filters.marks.has('optional') && !c.optional) return false;
      if (filters.marks.has('mine') && c.origin.id !== me?.id) return false;
      if (!isEmptyQuery(query)) {
        const cites = c.sourceId ? sources.get(c.sourceId) : null;
        if (!capsuleMatches(c, query, [cites?.title ?? '', ...(cites?.authors ?? [])])) return false;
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
          <h1>{snap.phase === 'gone' ? t('Project unavailable') : t('Cannot open this project')}</h1>
          <p className="muted">{snap.error}</p>
          <Link className="btn" to="/">{t('Back to your projects')}</Link>
        </div>
      </>
    );
  }

  const board = snap.board;
  const project = snap.project;
  const activeFilters = filters.kinds.size + filters.statuses.size + filters.tags.size + filters.marks.size;
  const shown = board.capsules.filter(matches).length;
  // Every tag on the board, by how many capsules carry it (a tag differing only in case is one).
  const tagCounts = new Map<string, { label: string; n: number }>();
  for (const c of board.capsules) for (const tag of c.tags ?? []) {
    const k = tag.toLowerCase();
    tagCounts.set(k, { label: tagCounts.get(k)?.label ?? tag, n: (tagCounts.get(k)?.n ?? 0) + 1 });
  }
  const tagList = [...tagCounts].sort((a, b) => b[1].n - a[1].n || a[1].label.localeCompare(b[1].label));
  const toggle = <T,>(key: 'kinds' | 'statuses' | 'tags' | 'marks', v: T) => setFilters((f) => {
    const s = new Set(f[key] as Set<T>);
    if (s.has(v)) s.delete(v); else s.add(v);
    return { ...f, [key]: s };
  });

  // Files and links brought to the board become sources in your library and capsules citing them.
  const canBring = canEdit && Boolean(me);
  const topicAt = (el: EventTarget | null) => (el as HTMLElement | null)?.closest<HTMLElement>('[data-topic]')?.dataset.topic ?? INBOX;

  async function bring(items: Brought, topic: string) {
    if (!items.files.length && !items.links.length) { toast(t('Drop files, or links from a browser.')); return; }
    if (bringing) { toast(t('Wait for the documents being added to finish.')); return; }
    const limit = config?.limits?.document;
    setBringing({ done: 0, total: items.files.filter((f) => !documentProblem(f, limit)).length + items.links.length });
    const r = await addToBoard(items, {
      topic, limit, dispatch: (op) => sync.dispatch(op),
      progress: (done, total) => setBringing({ done, total }),
    });
    setBringing(null);
    if (r.added) {
      toast(r.reused
        ? tn(r.added, 'Added {n} capsule, {reused} citing sources you already had.', 'Added {n} capsules, {reused} citing sources you already had.', { reused: r.reused })
        : tn(r.added, 'Added {n} capsule.', 'Added {n} capsules.'));
    }
    if (r.problems.length) toast(r.problems.length === 1 ? r.problems[0] : tn(r.problems.length, '{n} item could not be added. {first}', '{n} items could not be added. {first}', { first: r.problems[0] }));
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
      if (!canBring) { toast(me ? t('You can only view this board.') : t('Sign in to add documents.')); return; }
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
        <Button size="sm" onClick={() => setDialog('share')}><Share2 size={15} /> <span className="hide-sm">{t('Share')}</span></Button>
      )}>
        {me && <Link to="/" className="icon-btn back-link" aria-label={t('All projects')}><ArrowLeft size={18} /></Link>}
        <ProjectTitle title={project.title} canEdit={canEdit} onRename={(t) => sync.rename(t).catch((e) => toast(errorText(e)))} />
        <SaveState snap={snap} />
        {others.length > 0 && (
          <span className="presence" aria-label={t('Also here: {names}', { names: others.map((p) => p.name).join(', ') })}>
            {others.slice(0, 5).map((p) => {
              const open = p.capsuleId ? board.capsules.find((c) => c.id === p.capsuleId)?.title : null;
              const doing = open ? t('{name}: has “{title}” open', { name: p.name, title: open })
                : p.view === 'write' ? t('{name}: writing', { name: p.name }) : t('{name}: on the board', { name: p.name });
              return <span key={p.id} title={doing}><Avatar name={p.name} size={26} /></span>;
            })}
          </span>
        )}
      </AppHeader>

      {share && !me && (
        <div className="banner">
          <span>{linkRole === 'editor' ? t('You can view this board. Sign in to edit it.') : t('You are viewing a shared board.')}</span>
          <Link className="btn btn--sm" to={`/signin?next=${encodeURIComponent(`/s/${share}`)}`}>{t('Sign in')}</Link>
        </div>
      )}

      <div className="board-toolbar">
        <div className="board-toolbar__inner">
          <div className="segmented" role="group" aria-label={t('View')}>
            <button type="button" aria-pressed={view === 'board'} onClick={() => setView('board')} title={t('The board')}><LayoutGrid size={16} /> <span className="hide-md">{t('Board')}</span></button>
            <button type="button" aria-pressed={view === 'list'} onClick={() => setView('list')} title={t('A list, by topic')}><List size={16} /> <span className="hide-md">{t('List')}</span></button>
            <button type="button" aria-pressed={view === 'table'} onClick={() => setView('table')} title={t('A table, sorted by any column')}><Table2 size={16} /> <span className="hide-md">{t('Table')}</span></button>
            <button type="button" aria-pressed={view === 'timeline'} onClick={() => setView('timeline')} title={t('The capsules with a date, in order')}><CalendarDays size={16} /> <span className="hide-md">{t('Timeline')}</span></button>
            <button type="button" aria-pressed={view === 'write'} onClick={() => setView('write')} title={t('Write the piece from the board')}><PenLine size={16} /> <span className="hide-md">{t('Write')}</span></button>
          </div>
          {canEdit && (
            <span className="undo">
              <button type="button" className="icon-btn" aria-label={snap.undo ? t('Undo: {what}', { what: snap.undo }) : t('Nothing to undo')} title={snap.undo ? t('Undo: {what}', { what: snap.undo }) : t('Nothing to undo')}
                disabled={!snap.undo} onClick={() => undo('undo')}><Undo2 size={17} /></button>
              <button type="button" className="icon-btn" aria-label={snap.redo ? t('Redo: {what}', { what: snap.redo }) : t('Nothing to redo')} title={snap.redo ? t('Redo: {what}', { what: snap.redo }) : t('Nothing to redo')}
                disabled={!snap.redo} onClick={() => undo('redo')}><Redo2 size={17} /></button>
            </span>
          )}
          {view !== 'write' && <>
          <label className="search">
            <Search size={16} aria-hidden="true" />
            <span className="visually-hidden">{t('Search capsules')}</span>
            <input type="search" placeholder={t('Search')} value={filters.q} onChange={(e) => setFilters((f) => ({ ...f, q: e.target.value }))} />
          </label>
          <Button onClick={() => setShowFilters((v) => !v)} aria-expanded={showFilters} className={activeFilters ? 'is-active' : ''}>
            <ListFilter size={16} /> <span className="hide-sm">{t('Filters')}</span>{activeFilters ? ` (${activeFilters})` : ''}
          </Button>
          {(activeFilters > 0 || filters.q) && <span className="muted hide-sm">{t('{shown} of {total}', { shown, total: board.capsules.length })}</span>}
          </>}
          {bringing && <span className="sync"><Spinner label={t('Adding documents')} /> {t('Adding {n} of {total}…', { n: Math.min(bringing.done + 1, bringing.total), total: bringing.total })}</span>}
          <div className="grow" />
          {me && !share && (
            <Button onClick={() => { setPanel(null); setChat((c) => (c === 'open' ? 'hidden' : 'open')); }} aria-pressed={chat === 'open'}
              className={chat === 'open' ? 'is-active' : ''} title={t('Ask your AI about this board')}>
              <Sparkles size={16} /> <span className="hide-sm">{t('Ask AI')}</span>
            </Button>
          )}
          {canBring && view === 'board' && (
            <Button onClick={() => pickDocuments(INBOX)} disabled={Boolean(bringing)} title={t('Add files as sources, each with a capsule')}>
              <FilePlus size={16} /> <span className="hide-sm">{t('Add documents')}</span>
            </Button>
          )}
          {canEdit && view === 'board' && (
            <Button className="hide-sm" onClick={() => {
              const id = newId('t');
              const err = sync.dispatch({ op: 'addTopic', topic: { id, title: t('New topic') } });
              if (err) toast(err); else setTimeout(() => document.querySelector(`[data-topic="${id}"]`)?.scrollIntoView({ behavior: 'smooth', block: 'center' }), 50);
            }}><FolderInput size={16} /> {t('New topic')}</Button>
          )}
          {canEdit && view !== 'write' && <Button variant="primary" className="hide-sm" onClick={() => setPanel({ mode: 'add', topic: 'inbox' })}><Plus size={16} /> {t('New capsule')}</Button>}
          <Menu label={t('Project options')} icon={<MoreHorizontal size={18} />}>
            {(close) => (
              <>
                {canEdit && <MenuItem onClick={() => { close(); const id = newId('t'); const err = sync.dispatch({ op: 'addTopic', topic: { id, title: t('New topic') } }); if (err) toast(err); }}><FolderInput size={16} /> {t('New topic')}</MenuItem>}
                {canBring && !share && <MenuItem onClick={() => { close(); setDialog('import'); }}><MessageSquareQuote size={16} /> {t('Import from a conversation')}</MenuItem>}
                <MenuItem onClick={() => { close(); setDialog('activity'); }}><History size={16} /> {t('Activity')}</MenuItem>
                <MenuItem onClick={() => { close(); setDialog('trash'); }}><Trash2 size={16} /> {t('Trash ({n})', { n: board.trash.length })}</MenuItem>
                <MenuItem onClick={() => { close(); location.href = `/api/projects/${projectId}/export${share ? `?share=${encodeURIComponent(share)}` : ''}`; }}><Download size={16} /> {t('Export as JSON')}</MenuItem>
                {me && project.role === 'owner' && <MenuItem onClick={() => { close(); setDialog('share'); }}><Share2 size={16} /> {t('Share')}</MenuItem>}
                {me && !share && (
                  <>
                    <div className="menu__sep" />
                    <MenuItem danger onClick={() => { close(); setDialog('delete'); }}>
                      {project.role === 'owner' ? <><Trash2 size={16} /> {t('Delete project')}</> : <><LogOut size={16} /> {t('Leave project')}</>}
                    </MenuItem>
                  </>
                )}
              </>
            )}
          </Menu>
        </div>
        {showFilters && view !== 'write' && (
          <div className="board-toolbar__inner filters">
            <div className="chips" role="group" aria-label={t('Kind')}>
              {KINDS.map((k) => (
                <button key={k.id} type="button" className="chip" aria-pressed={filters.kinds.has(k.id)} onClick={() => toggle('kinds', k.id)}>
                  <KindBadge kind={k.id} /> {t(k.label)} <span className="chip__n">{board.capsules.filter((c) => c.type === k.id).length}</span>
                </button>
              ))}
            </div>
            <div className="chips" role="group" aria-label={t('Status')}>
              {STATUSES.map((s) => (
                <button key={s.id} type="button" className="chip" aria-pressed={filters.statuses.has(s.id)} onClick={() => toggle('statuses', s.id)}>
                  <StatusSwatch status={s.id} /> {t(s.label)} <span className="chip__n">{board.capsules.filter((c) => c.status === s.id).length}</span>
                </button>
              ))}
            </div>
            {tagList.length > 0 && (
              <div className="chips" role="group" aria-label={t('Tags')}>
                {tagList.map(([k, { label, n }]) => (
                  <button key={k} type="button" className="chip" aria-pressed={filters.tags.has(k)} onClick={() => toggle('tags', k)}>
                    #{label} <span className="chip__n">{n}</span>
                  </button>
                ))}
              </div>
            )}
            <div className="chips" role="group" aria-label={t('Marks')}>
              <button type="button" className="chip" aria-pressed={filters.marks.has('check')} onClick={() => toggle('marks', 'check')}>
                <span className="mark mark--check">!</span> {t('To check')} <span className="chip__n">{board.capsules.filter((c) => c.check).length}</span>
              </button>
              <button type="button" className="chip" aria-pressed={filters.marks.has('optional')} onClick={() => toggle('marks', 'optional')}>{t('Optional')}</button>
              {me && <button type="button" className="chip" aria-pressed={filters.marks.has('mine')} onClick={() => toggle('marks', 'mine')}>{t('Added by me')}</button>}
              {board.capsules.some((c) => c.aiRequest === 'waiting') && (
                <button type="button" className="chip" aria-pressed={filters.marks.has('ai')} onClick={() => toggle('marks', 'ai')}>
                  <span className="mark mark--ai" /> {t('Waiting for AI')}
                </button>
              )}
              {activeFilters > 0 && <Button size="sm" variant="ghost" onClick={() => setFilters((f) => ({ ...f, kinds: new Set(), statuses: new Set(), tags: new Set(), marks: new Set() }))}>{t('Clear')}</Button>}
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
      ) : view === 'board' ? (
        <main className="board" {...dropProps}>
          <BoardView board={board} canEdit={canEdit} openId={panel && 'id' in panel ? panel.id : null} matches={matches}
            onOpen={(id) => setPanel({ mode: 'view', id })} onAdd={(topic) => setPanel({ mode: 'add', topic })} dispatch={dispatch}
            dropTopic={dropTopic} onAddDocuments={canBring ? pickDocuments : undefined} />
        </main>
      ) : (
        <main className="views">
          {(() => {
            const props = { board, matches, openId: focusId, onOpen: (id: string) => setPanel({ mode: 'view', id }), sourceOf: sourceTitle };
            return view === 'list' ? <ListView {...props} /> : view === 'table' ? <TableView {...props} /> : <TimelineView {...props} />;
          })()}
        </main>
      )}
      <input ref={filePicker} type="file" multiple accept={DOCUMENT_ACCEPT} hidden
        onChange={(e) => { const files = [...(e.target.files ?? [])]; e.target.value = ''; if (files.length) void bring({ files, links: [] }, pickInto.current); }} />

      {canEdit && view !== 'write' && (
        <button type="button" className="fab show-sm" aria-label={t('New capsule')} onClick={() => setPanel({ mode: 'add', topic: 'inbox' })}><Plus size={24} /></button>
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
      <Dialog open={dialog === 'delete'} onClose={() => setDialog(null)} title={project.role === 'owner' ? t('Delete this project?') : t('Leave this project?')}>
        <p>{project.role === 'owner'
          ? t('“{title}” will disappear for you and everyone you shared it with. Export it first if you want a copy.', { title: project.title })
          : t('“{title}” will leave your list. The owner can invite you again.', { title: project.title })}</p>
        <div className="row row--end">
          <Button onClick={() => setDialog(null)}>{t('Cancel')}</Button>
          <Button variant="danger-solid" onClick={remove}>{project.role === 'owner' ? t('Delete') : t('Leave')}</Button>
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
    return <h1 className="project-title"><button type="button" className="project-title__btn" title={t('Rename')} onClick={() => setEditing(true)}>{title}</button></h1>;
  }
  const commit = () => {
    setEditing(false);
    const t = value.trim();
    if (t && t !== title) onRename(t); else setValue(title);
  };
  return (
    <input className="input project-title__input" aria-label={t('Project title')} autoFocus value={value} maxLength={160}
      onChange={(e) => setValue(e.target.value)} onBlur={commit}
      onKeyDown={(e) => { if (e.key === 'Enter') commit(); if (e.key === 'Escape') { setValue(title); setEditing(false); } }} />
  );
}

function SaveState({ snap }: { snap: SyncSnapshot }) {
  if (snap.save === 'offline') {
    return <span className="sync sync--offline" title={t('Changes are kept on this device and sent when the connection is back.')}><CloudOff size={14} /> <span className="hide-sm">{t('Offline')}{snap.pending ? ` · ${t('{n} waiting', { n: snap.pending })}` : ''}</span></span>;
  }
  if (snap.save === 'saving' || snap.pending) return <span className="sync"><Spinner label={t('Saving')} /> <span className="hide-sm">{t('Saving…')}</span></span>;
  if (snap.save === 'error') return <span className="sync sync--error">{t('Not saved')}</span>;
  return (
    <span className="sync" title={snap.savedAt ? t('Saved {when}', { when: when(snap.savedAt) }) : t('Everything is saved')}>
      <Check size={14} /> <span className="hide-sm">{t('Saved')}</span>
    </span>
  );
}
