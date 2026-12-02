import { useEffect, useMemo, useState, useSyncExternalStore } from 'react';
import { Link, useNavigate, useParams } from 'react-router';
import { ArrowLeft, Check, CloudOff, Download, FolderInput, ListFilter, LogOut, MoreHorizontal, Plus, Search, Share2, Trash2 } from 'lucide-react';
import { AppHeader } from '../components/AppHeader.tsx';
import { Button, Dialog, Menu, MenuItem, Spinner, KindBadge, StatusSwatch, useToast } from '../components/ui.tsx';
import { useSession } from '../lib/session.tsx';
import { ProjectSync, type SyncSnapshot } from '../lib/sync.ts';
import { api, errorText } from '../lib/api.ts';
import { when } from '../lib/format.ts';
import { BoardView } from '../board/Board.tsx';
import { CapsulePanel, type PanelState } from '../board/CapsulePanel.tsx';
import { ShareDialog } from '../board/ShareDialog.tsx';
import { TrashDialog } from '../board/TrashDialog.tsx';
import { KINDS, STATUSES, newId, type Capsule, type KindId, type StatusId } from '@paperclip/core/model';

export function ProjectRoute() {
  const { projectId } = useParams();
  return <ProjectView key={projectId} projectId={projectId!} share={null} />;
}

/** /s/<token>: signed-in people join and land on the project; others view it right here. */
export function SharedLinkPage() {
  const { token } = useParams();
  const { status } = useSession();
  const navigate = useNavigate();
  const [info, setInfo] = useState<{ project: { id: string; title: string; owner: string | null }; role: 'editor' | 'viewer'; memberRole: string | null } | null>(null);
  const [error, setError] = useState('');

  useEffect(() => {
    if (status === 'loading') return;
    let cancelled = false;
    (async () => {
      try {
        const r = await api<NonNullable<typeof info>>(`/api/share/${token}`);
        if (cancelled) return;
        if (status === 'signed-in') {
          if (!r.memberRole) await api(`/api/share/${token}/join`, { method: 'POST' });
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
  const { me } = useSession();
  const toast = useToast();
  const navigate = useNavigate();
  const actor = me ? { kind: 'user' as const, id: me.id, name: me.name || me.email.split('@')[0] } : null;
  const sync = useMemo(() => new ProjectSync(projectId, { share, actor }), [projectId, share, me?.id]); // eslint-disable-line react-hooks/exhaustive-deps
  const snap = useSyncExternalStore(sync.subscribe, sync.getSnapshot);
  const [panel, setPanel] = useState<PanelState>(null);
  const [filters, setFilters] = useState<Filters>({ kinds: new Set(), statuses: new Set(), marks: new Set(), q: '' });
  const [showFilters, setShowFilters] = useState(false);
  const [dialog, setDialog] = useState<null | 'share' | 'trash' | 'delete'>(null);

  useEffect(() => {
    sync.onNotice = (m) => toast(m);
    sync.start();
    return () => sync.stop();
  }, [sync, toast]);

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
        const hay = [c.title, c.detail, c.source, c.ref, c.next, c.check].join(' ').toLowerCase();
        if (!words.every((w) => hay.includes(w))) return false;
      }
      return true;
    };
  }, [filters, me?.id]);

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

  async function remove() {
    try {
      if (project.role === 'owner') await api(`/api/projects/${projectId}`, { method: 'DELETE' });
      else await api(`/api/projects/${projectId}/leave`, { method: 'POST' });
      navigate('/');
    } catch (e) { toast(errorText(e)); }
  }

  return (
    <>
      <AppHeader actions={project.role === 'owner' && (
        <Button size="sm" onClick={() => setDialog('share')}><Share2 size={15} /> <span className="hide-sm">Share</span></Button>
      )}>
        {me && <Link to="/" className="icon-btn back-link" aria-label="All projects"><ArrowLeft size={18} /></Link>}
        <ProjectTitle title={project.title} canEdit={canEdit} onRename={(t) => sync.rename(t).catch((e) => toast(errorText(e)))} />
        <SaveState snap={snap} />
      </AppHeader>

      {share && !me && (
        <div className="banner">
          <span>{linkRole === 'editor' ? 'You can view this board. Sign in to edit it.' : 'You are viewing a shared board.'}</span>
          <Link className="btn btn--sm" to={`/signin?next=${encodeURIComponent(`/s/${share}`)}`}>Sign in</Link>
        </div>
      )}

      <div className="board-toolbar">
        <div className="board-toolbar__inner">
          <label className="search">
            <Search size={16} aria-hidden="true" />
            <span className="visually-hidden">Search capsules</span>
            <input type="search" placeholder="Search" value={filters.q} onChange={(e) => setFilters((f) => ({ ...f, q: e.target.value }))} />
          </label>
          <Button onClick={() => setShowFilters((v) => !v)} aria-expanded={showFilters} className={activeFilters ? 'is-active' : ''}>
            <ListFilter size={16} /> <span className="hide-sm">Filters</span>{activeFilters ? ` (${activeFilters})` : ''}
          </Button>
          {(activeFilters > 0 || filters.q) && <span className="muted hide-sm">{shown} of {board.capsules.length}</span>}
          <div className="grow" />
          {canEdit && (
            <Button className="hide-sm" onClick={() => {
              const id = newId('t');
              const err = sync.dispatch({ op: 'addTopic', topic: { id, title: 'New topic' } });
              if (err) toast(err); else setTimeout(() => document.querySelector(`[data-topic="${id}"]`)?.scrollIntoView({ behavior: 'smooth', block: 'center' }), 50);
            }}><FolderInput size={16} /> New topic</Button>
          )}
          {canEdit && <Button variant="primary" className="hide-sm" onClick={() => setPanel({ mode: 'add', topic: 'inbox' })}><Plus size={16} /> New capsule</Button>}
          <Menu label="Project options" icon={<MoreHorizontal size={18} />}>
            {(close) => (
              <>
                {canEdit && <MenuItem onClick={() => { close(); const id = newId('t'); const err = sync.dispatch({ op: 'addTopic', topic: { id, title: 'New topic' } }); if (err) toast(err); }}><FolderInput size={16} /> New topic</MenuItem>}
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
        {showFilters && (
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

      <main className="board">
        <BoardView board={board} canEdit={canEdit} openId={panel && 'id' in panel ? panel.id : null} matches={matches}
          onOpen={(id) => setPanel({ mode: 'view', id })} onAdd={(topic) => setPanel({ mode: 'add', topic })} dispatch={dispatch} />
      </main>

      {canEdit && (
        <button type="button" className="fab show-sm" aria-label="New capsule" onClick={() => setPanel({ mode: 'add', topic: 'inbox' })}><Plus size={24} /></button>
      )}

      <CapsulePanel state={panel} setState={setPanel} board={board} projectId={projectId} share={share} canEdit={canEdit} dispatch={dispatch} />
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
    </>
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
