import { useState } from 'react';
import { useMutation, useQuery } from '@tanstack/react-query';
import { Link, useNavigate } from 'react-router';
import { Download, LogOut, MoreHorizontal, Plus, Trash2, Upload, Users } from 'lucide-react';
import { AppHeader } from '../components/AppHeader.tsx';
import { Button, Dialog, Menu, MenuItem, Spinner, useToast } from '../components/ui.tsx';
import { client, unwrap, errorText, NetworkError, type Schemas } from '../server/client.ts';
import { keys } from '../server/query-client.ts';
import { removeProject } from '../server/projects.ts';
import { load, save } from '../lib/storage.ts';
import { ago, plural } from '../lib/format.ts';
import { STATUSES } from '@paperclip/core/model';
import { NewProjectDialog } from './NewProjectDialog.tsx';

type ProjectListItem = Schemas['ProjectListItemDto'];

/** The list is kept on the device, so it shows at once, and offline. */
const CACHE = 'paperclip:projects';

export function ProjectsPage() {
  const toast = useToast();
  const [creating, setCreating] = useState<null | 'new' | 'import'>(null);
  const [confirm, setConfirm] = useState<ProjectListItem | null>(null);

  const list = useQuery({
    queryKey: keys.projects,
    queryFn: async () => {
      const r = await unwrap(client.GET('/api/projects'));
      save(CACHE, r.projects);
      return r.projects;
    },
    initialData: () => load<ProjectListItem[]>(CACHE) ?? undefined,
    // The saved list is shown, then replaced by the server's straight away.
    initialDataUpdatedAt: 0,
  });
  const projects = list.data ?? null;
  const error = !list.error ? '' : list.error instanceof NetworkError ? 'Offline: showing the list saved on this device.' : errorText(list.error);

  const removal = useMutation({
    mutationFn: (p: ProjectListItem) => removeProject(p.id, p.role),
    onSuccess: (_, p) => {
      toast(p.role === 'owner' ? `“${p.title}” was deleted.` : `You left “${p.title}”.`);
      setConfirm(null);
    },
    onError: (e) => toast(errorText(e)),
  });
  const remove = (p: ProjectListItem) => removal.mutate(p);

  const mine = projects?.filter((p) => p.role === 'owner') ?? [];
  const shared = projects?.filter((p) => p.role !== 'owner') ?? [];

  return (
    <>
      <AppHeader />
      <main className="page">
        <div className="page__head">
          <h1>Projects</h1>
          <div className="row">
            <Button onClick={() => setCreating('import')}><Upload size={16} /> Import</Button>
            <Button variant="primary" onClick={() => setCreating('new')}><Plus size={16} /> New project</Button>
          </div>
        </div>
        {error && <p className="callout callout--warning">{error}</p>}
        {projects === null ? (
          <div className="center"><Spinner /></div>
        ) : projects.length === 0 ? (
          <div className="empty">
            <h2>Start your first project</h2>
            <p>A project is one piece of writing. Collect its material as capsules, sort them by topic, and track what is written.</p>
            <div className="row">
              <Button variant="primary" onClick={() => setCreating('new')}><Plus size={16} /> New project</Button>
              <Button onClick={() => setCreating('import')}><Upload size={16} /> Import a board file</Button>
            </div>
          </div>
        ) : (
          <>
            {mine.length > 0 && <ProjectGrid title={shared.length ? 'Your projects' : null} projects={mine} onRemove={setConfirm} />}
            {shared.length > 0 && <ProjectGrid title="Shared with you" projects={shared} onRemove={setConfirm} />}
          </>
        )}
      </main>
      <NewProjectDialog mode={creating} onClose={() => setCreating(null)} />
      <Dialog open={confirm !== null} onClose={() => setConfirm(null)} title={confirm?.role === 'owner' ? 'Delete this project?' : 'Leave this project?'}>
        {confirm && (
          <>
            <p>
              {confirm.role === 'owner'
                ? <>“{confirm.title}” will disappear for you and for everyone you shared it with. Export it first if you want a copy.</>
                : <>“{confirm.title}” will leave your list. The owner can invite you again.</>}
            </p>
            <div className="row row--end">
              <Button onClick={() => setConfirm(null)}>Cancel</Button>
              <Button variant="danger-solid" disabled={removal.isPending} onClick={() => remove(confirm)}>{confirm.role === 'owner' ? 'Delete' : 'Leave'}</Button>
            </div>
          </>
        )}
      </Dialog>
    </>
  );
}

function ProjectGrid({ title, projects, onRemove }: { title: string | null; projects: ProjectListItem[]; onRemove: (p: ProjectListItem) => void }) {
  return (
    <section className="project-section">
      {title && <h2 className="section-title">{title}</h2>}
      <div className="project-grid">
        {projects.map((p) => <ProjectCard key={p.id} p={p} onRemove={onRemove} />)}
      </div>
    </section>
  );
}

function ProjectCard({ p, onRemove }: { p: ProjectListItem; onRemove: (p: ProjectListItem) => void }) {
  const navigate = useNavigate();
  const s = p.summary;
  const total = s.capsules || 0;
  return (
    <article className="project-card">
      <Link to={`/p/${p.id}`} className="project-card__link">
        <h3>{p.title}</h3>
        <p className="project-card__meta">
          {plural(total, 'capsule')} · {plural(s.topics ? s.topics - 1 : 0, 'topic')} · edited {ago(p.updatedAt)}
        </p>
        {total > 0 ? (
          <div className="progress" aria-label={`${s.byStatus.written ?? 0} of ${total} written`}>
            {STATUSES.map((st) => (s.byStatus[st.id] ? <span key={st.id} data-status={st.id} style={{ width: `${(100 * s.byStatus[st.id]) / total}%` }} /> : null))}
          </div>
        ) : <div className="progress" />}
        <p className="project-card__foot">
          {p.role !== 'owner' && <span className="pill"><Users size={12} /> {p.owner.name || p.owner.email} · {p.role === 'editor' ? 'can edit' : 'can view'}</span>}
          {s.toCheck > 0 && <span className="pill pill--check">{s.toCheck} to check</span>}
          <span className="pill pill--written">{s.byStatus.written ?? 0} written</span>
        </p>
      </Link>
      <div className="project-card__menu">
        <Menu label={`Options for ${p.title}`} icon={<MoreHorizontal size={18} />}>
          {(close) => (
            <>
              <MenuItem onClick={() => { close(); navigate(`/p/${p.id}`); }}>Open</MenuItem>
              <MenuItem onClick={() => { close(); location.href = `/api/projects/${p.id}/export`; }}><Download size={16} /> Export as JSON</MenuItem>
              <div className="menu__sep" />
              <MenuItem danger onClick={() => { close(); onRemove(p); }}>
                {p.role === 'owner' ? <><Trash2 size={16} /> Delete</> : <><LogOut size={16} /> Leave</>}
              </MenuItem>
            </>
          )}
        </Menu>
      </div>
    </article>
  );
}
