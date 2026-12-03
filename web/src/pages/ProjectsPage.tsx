import { useState } from 'react';
import { useMutation } from '@tanstack/react-query';
import { Link, useNavigate } from 'react-router';
import { Download, LogOut, MoreHorizontal, Plus, Trash2, Upload, Users } from 'lucide-react';
import { AppHeader } from '../components/AppHeader.tsx';
import { Button, Dialog, Menu, MenuItem, MenuSeparator, Spinner, useToast } from '../components/ui.tsx';
import { errorText, NetworkError } from '../server/client.ts';
import { removeProject, useProjects, type ProjectListItem } from '../server/projects.ts';
import { ago } from '../lib/format.ts';
import { t, tn } from '../lib/i18n.ts';
import { useSession } from '../lib/session.tsx';
import { STATUSES } from '@paperclip/core/model';
import { NewProjectDialog } from './NewProjectDialog.tsx';

export function ProjectsPage() {
  const toast = useToast();
  const { config } = useSession();
  const [creating, setCreating] = useState<null | 'new' | 'import'>(null);
  const [confirm, setConfirm] = useState<ProjectListItem | null>(null);

  const list = useProjects();
  const projects = list.data ?? null;
  const error = !list.error ? '' : list.error instanceof NetworkError ? t('Offline: showing the list saved on this device.') : errorText(list.error);

  const removal = useMutation({
    mutationFn: (p: ProjectListItem) => removeProject(p.id, p.role),
    onSuccess: (_, p) => {
      toast(p.role === 'owner' ? t('“{title}” was deleted.', { title: p.title }) : t('You left “{title}”.', { title: p.title }));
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
          <h1>{t('Projects')}</h1>
          <div className="row">
            <Button onClick={() => setCreating('import')}><Upload size={16} /> {t('Import')}</Button>
            <Button variant="primary" onClick={() => setCreating('new')}><Plus size={16} /> {t('New project')}</Button>
          </div>
        </div>
        {error && <p className="callout callout--warning">{error}</p>}
        {projects === null ? (
          <div className="center"><Spinner /></div>
        ) : projects.length === 0 ? (
          <div className="empty">
            <h2>{t('Start your first project')}</h2>
            <p>{t('A project is one piece of writing. Collect its material as capsules, sort them by topic, and track what is written.')}</p>
            <div className="row">
              <Button variant="primary" onClick={() => setCreating('new')}><Plus size={16} /> {t('New project')}</Button>
              <Button onClick={() => setCreating('import')}><Upload size={16} /> {t('Import a board file')}</Button>
            </div>
          </div>
        ) : (
          <>
            {mine.length > 0 && <ProjectGrid title={shared.length ? t('Your projects') : null} projects={mine} onRemove={setConfirm} />}
            {shared.length > 0 && <ProjectGrid title={t('Shared with you')} projects={shared} onRemove={setConfirm} />}
          </>
        )}
      </main>
      <NewProjectDialog mode={creating} onClose={() => setCreating(null)} />
      <Dialog open={confirm !== null} onClose={() => setConfirm(null)} title={confirm?.role === 'owner' ? t('Delete this project?') : t('Leave this project?')}>
        {confirm && (
          <>
            <p>
              {confirm.role === 'owner'
                ? t('“{title}” will disappear for you and for everyone you shared it with. Export it first if you want a copy.', { title: confirm.title })
                : t('“{title}” will leave your list. The owner can invite you again.', { title: confirm.title })}
            </p>
            {confirm.role === 'owner' && config?.quota && (
              <p className="muted">{t('It counts in your storage until it is removed for good, after {days} days or from Settings.', { days: config.purgeAfterDays })}</p>
            )}
            <div className="row row--end">
              <Button onClick={() => setConfirm(null)}>{t('Cancel')}</Button>
              <Button variant="danger-solid" disabled={removal.isPending} onClick={() => remove(confirm)}>{confirm.role === 'owner' ? t('Delete') : t('Leave')}</Button>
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
      {/* Always a heading above the cards' own, said even where it is not shown (lot 13). */}
      <h2 className={title ? 'section-title' : 'visually-hidden'}>{title ?? t('Your projects')}</h2>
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
          {tn(total, '{n} capsule', '{n} capsules')} · {tn(s.topics ? s.topics - 1 : 0, '{n} topic', '{n} topics')} · {t('edited {when}', { when: ago(p.updatedAt) })}
        </p>
        {total > 0 ? (
          <div className="progress" aria-label={t('{n} of {total} written', { n: s.byStatus.written ?? 0, total })}>
            {STATUSES.map((st) => (s.byStatus[st.id] ? <span key={st.id} data-status={st.id} style={{ width: `${(100 * s.byStatus[st.id]) / total}%` }} /> : null))}
          </div>
        ) : <div className="progress" />}
        <p className="project-card__foot">
          {p.role !== 'owner' && <span className="tag"><Users size={12} /> {p.owner.name || p.owner.email} · {p.role === 'editor' ? t('can edit') : t('can view')}</span>}
          {s.toCheck > 0 && <span className="tag tag--check">{t('{n} to check', { n: s.toCheck })}</span>}
          <span className="tag tag--accent">{t('{n} written', { n: s.byStatus.written ?? 0 })}</span>
        </p>
      </Link>
      <div className="project-card__menu">
        <Menu label={t('Options for {title}', { title: p.title })} icon={<MoreHorizontal size={18} />}>
          {(close) => (
            <>
              <MenuItem onClick={() => { close(); navigate(`/p/${p.id}`); }}>{t('Open')}</MenuItem>
              <MenuItem onClick={() => { close(); location.href = `/api/projects/${p.id}/export`; }}><Download size={16} /> {t('Export as JSON')}</MenuItem>
              <MenuSeparator />
              <MenuItem danger onClick={() => { close(); onRemove(p); }}>
                {p.role === 'owner' ? <><Trash2 size={16} /> {t('Delete')}</> : <><LogOut size={16} /> {t('Leave')}</>}
              </MenuItem>
            </>
          )}
        </Menu>
      </div>
    </article>
  );
}
