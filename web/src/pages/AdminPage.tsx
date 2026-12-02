import { useDeferredValue, useState, type FormEvent } from 'react';
import { Link } from 'react-router';
import { ArrowLeft, ExternalLink } from 'lucide-react';
import { REPORT_REASONS } from '@paperclip/core/moderation';
import { AppHeader } from '../components/AppHeader.tsx';
import { Button, Dialog, Field, Spinner, useToast } from '../components/ui.tsx';
import {
  dismissReport, liftSuspension, removePage, restorePage, suspendAccount, useAdminAccounts, useAdminOverview, useAdminReports,
  type AdminAccount, type AdminReport,
} from '../server/admin.ts';
import { errorText } from '../server/client.ts';
import { ago, bytes } from '../lib/format.ts';
import { t, tn } from '../lib/i18n.ts';
import { useSession } from '../lib/session.tsx';

type Owner = { id: string; name: string; email: string };

/**
 * The operator's page (lot 7, ADMIN_EMAILS): the server at a glance, the reports of
 * published pages, and the accounts with their storage. Each action asks the API, which
 * checks again that you are the operator.
 */
export function AdminPage() {
  const { me } = useSession();
  const toast = useToast();
  const [suspending, setSuspending] = useState<Owner | null>(null);

  /** Runs an action and says how it went. */
  const act = async (run: () => Promise<unknown>, done: string) => {
    try {
      await run();
      toast(done);
    } catch (e) {
      toast(errorText(e));
    }
  };

  return (
    <>
      <AppHeader>
        <Link to="/" className="icon-btn back-link" aria-label={t('All projects')}><ArrowLeft size={18} /></Link>
        <h1 className="project-title">{t('Admin')}</h1>
      </AppHeader>
      {!me?.admin ? (
        <main className="center">
          <h1>{t('Nothing here')}</h1>
          <p className="muted">{t('This page is for the operator of this server.')}</p>
        </main>
      ) : (
        <main className="page admin">
          <Overview />
          <Reports act={act} onSuspend={setSuspending} />
          <Accounts act={act} onSuspend={setSuspending} />
          <SuspendDialog owner={suspending} onClose={() => setSuspending(null)} act={act} />
        </main>
      )}
    </>
  );
}

type Act = (run: () => Promise<unknown>, done: string) => Promise<void>;

function Overview() {
  const q = useAdminOverview();
  if (q.isPending) return <section className="card"><Spinner /></section>;
  if (q.isError) return <section className="card"><p className="form-error">{errorText(q.error)}</p></section>;
  const o = q.data;
  const s = o.storage;
  return (
    <section className="card">
      <h2>{t('This server')}</h2>
      <dl className="admin__stats">
        <div><dt>{t('Accounts')}</dt><dd>{o.accounts}</dd>{o.suspended > 0 && <dd className="muted">{tn(o.suspended, '{n} account suspended', '{n} accounts suspended')}</dd>}</div>
        <div><dt>{t('Projects')}</dt><dd>{o.projects}</dd>{o.deletedProjects > 0 && <dd className="muted">{tn(o.deletedProjects, '{n} deleted project waits for the purge', '{n} deleted projects wait for the purge')}</dd>}</div>
        <div><dt>{t('Open reports')}</dt><dd>{o.openReports}</dd></div>
        <div>
          <dt>{t('Stored')}</dt><dd>{bytes(s.total)}</dd>
          <dd className="muted">{t('images {images}, documents {documents}, boards {boards}, published {published}', {
            images: bytes(s.images), documents: bytes(s.documents), boards: bytes(s.boards), published: bytes(s.publications),
          })}</dd>
        </div>
        {o.disk && <div><dt>{t('Disk')}</dt><dd>{t('{free} free', { free: bytes(o.disk.free) })}</dd><dd className="muted">{t('of {size}', { size: bytes(o.disk.size) })}</dd></div>}
        <div>
          <dt>{t('Limits')}</dt>
          <dd>{o.limits.quota ? t('{quota} per account', { quota: bytes(o.limits.quota) }) : t('No storage quota')}</dd>
          <dd className="muted">
            {o.limits.signup === 'invite-only' ? t('Invited people only') : o.limits.maxUsers ? t('Open, up to {n} accounts', { n: o.limits.maxUsers }) : t('Open to anyone')}
            {' · '}{o.limits.publishing ? t('Publishing on') : t('Publishing off')}
          </dd>
        </div>
      </dl>
    </section>
  );
}

const reasonLabel = (id: string) => t(REPORT_REASONS.find((r) => r.id === id)?.label ?? id);

function Reports({ act, onSuspend }: { act: Act; onSuspend: (o: Owner) => void }) {
  const [all, setAll] = useState(false);
  const q = useAdminReports(all);
  return (
    <section className="card">
      <div className="row">
        <h2 className="grow">{t('Reports')}</h2>
        <label className="row"><input type="checkbox" checked={all} onChange={(e) => setAll(e.target.checked)} /> {t('Show closed reports')}</label>
      </div>
      {q.isPending ? <Spinner /> : q.isError ? <p className="form-error">{errorText(q.error)}</p> : q.data.reports.length === 0 ? (
        <p className="muted">{all ? t('Nobody has reported a page.') : t('No report is waiting.')}</p>
      ) : (
        <ul className="admin__list">
          {q.data.reports.map((r) => <ReportItem key={r.id} r={r} act={act} onSuspend={onSuspend} />)}
        </ul>
      )}
    </section>
  );
}

function ReportItem({ r, act, onSuspend }: { r: AdminReport; act: Act; onSuspend: (o: Owner) => void }) {
  const state = { up: t('Up'), unpublished: t('Unpublished by its owner'), removed: t('Removed') }[r.page.state as 'up' | 'unpublished' | 'removed'];
  return (
    <li className="admin__item">
      <div className="row">
        <a href={r.page.url} target="_blank" rel="noopener" className="admin__title">{r.page.title} <ExternalLink size={13} /></a>
        <span className={r.page.state === 'up' ? 'pill' : 'pill pill--warning'}>{state}</span>
      </div>
      <p><strong>{reasonLabel(r.reason)}</strong> · {ago(r.createdAt)}{r.email && <> · <a href={`mailto:${r.email}`}>{r.email}</a></>}</p>
      {r.details && <blockquote className="admin__details">{r.details}</blockquote>}
      <p className="muted">
        {t('Owner: {name} ({email})', { name: r.page.owner.name || r.page.owner.email.split('@')[0], email: r.page.owner.email })}
        {r.page.owner.suspended && <> <span className="pill pill--warning">{t('Suspended')}</span></>}
      </p>
      {r.resolvedAt ? (
        <p className="muted">{r.resolution === 'removed' ? t('Closed {when}: the page was removed.', { when: ago(r.resolvedAt) }) : t('Closed {when}: dismissed.', { when: ago(r.resolvedAt) })}</p>
      ) : null}
      <div className="row">
        {r.page.state === 'up' && <Button size="sm" variant="danger" onClick={() => void act(() => removePage(r.page.id), t('The page was removed.'))}>{t('Remove the page')}</Button>}
        {r.page.state === 'removed' && <Button size="sm" onClick={() => void act(() => restorePage(r.page.id), t('The page is back.'))}>{t('Restore the page')}</Button>}
        {!r.resolvedAt && <Button size="sm" onClick={() => void act(() => dismissReport(r.id), t('Report dismissed.'))}>{t('Dismiss')}</Button>}
        {!r.page.owner.suspended && <Button size="sm" variant="ghost" onClick={() => onSuspend(r.page.owner)}>{t('Suspend the owner…')}</Button>}
      </div>
    </li>
  );
}

function Accounts({ act, onSuspend }: { act: Act; onSuspend: (o: Owner) => void }) {
  const [search, setSearch] = useState('');
  const q = useAdminAccounts(useDeferredValue(search.trim()));
  const quota = useAdminOverview().data?.limits.quota ?? null;
  return (
    <section className="card">
      <div className="row">
        <h2 className="grow">{t('Accounts')}</h2>
        <input className="input" type="search" placeholder={t('Search by address or name')} aria-label={t('Search accounts')} value={search} onChange={(e) => setSearch(e.target.value)} />
      </div>
      {q.isPending ? <Spinner /> : q.isError ? <p className="form-error">{errorText(q.error)}</p> : q.data.accounts.length === 0 ? (
        <p className="muted">{t('No account matches.')}</p>
      ) : (
        <>
          <ul className="admin__list">
            {q.data.accounts.map((a) => <AccountItem key={a.id} a={a} quota={quota} act={act} onSuspend={onSuspend} />)}
          </ul>
          {q.data.more && <p className="muted">{t('Only the newest 200 are listed: search to find others.')}</p>}
        </>
      )}
    </section>
  );
}

function AccountItem({ a, quota, act, onSuspend }: { a: AdminAccount; quota: number | null; act: Act; onSuspend: (o: Owner) => void }) {
  const { me } = useSession();
  const share = quota ? Math.min(100, Math.round((100 * a.storage.total) / quota)) : null;
  return (
    <li className="admin__item">
      <div className="row">
        <strong className="admin__title">{a.name || a.email.split('@')[0]}</strong>
        <span className="muted">{a.email}</span>
        {!a.emailVerified && <span className="pill">{t('Unconfirmed')}</span>}
        {a.suspension && <span className="pill pill--warning">{t('Suspended')}</span>}
      </div>
      <p className="muted">
        {t('Joined {when}', { when: ago(a.createdAt) })}
        {a.lastSeenAt && <> · {t('last seen {when}', { when: ago(a.lastSeenAt) })}</>}
        {' · '}{tn(a.projects, '{n} project', '{n} projects')}
        {' · '}{share === null ? bytes(a.storage.total) : t('{used} ({share}% of the quota)', { used: bytes(a.storage.total), share })}
      </p>
      {a.suspension?.reason && <p className="muted">{t('Suspended {when}: {reason}', { when: ago(a.suspension.at), reason: a.suspension.reason })}</p>}
      <div className="row">
        {a.suspension
          ? <Button size="sm" onClick={() => void act(() => liftSuspension(a.id), t('The account can sign in again.'))}>{t('Lift the suspension')}</Button>
          : a.id !== me?.id && <Button size="sm" variant="ghost" onClick={() => onSuspend(a)}>{t('Suspend…')}</Button>}
      </div>
    </li>
  );
}

function SuspendDialog({ owner, onClose, act }: { owner: Owner | null; onClose: () => void; act: Act }) {
  const [reason, setReason] = useState('');
  const submit = (e: FormEvent) => {
    e.preventDefault();
    if (!owner) return;
    void act(async () => {
      const r = await suspendAccount(owner.id, reason.trim());
      setReason('');
      onClose();
      return r;
    }, t('The account is suspended.'));
  };
  return (
    <Dialog open={owner !== null} onClose={onClose} title={t('Suspend this account')}>
      {owner && (
        <form className="form" onSubmit={submit}>
          <p>{t('{name} ({email}) is signed out everywhere, cannot sign in or use connected AI apps, and every page they published is removed. Lifting the suspension later lets them sign in; the pages stay removed until you restore them.', {
            name: owner.name || owner.email.split('@')[0], email: owner.email,
          })}</p>
          <Field label={t('Why (for you only)')} htmlFor="sus-reason">
            <textarea id="sus-reason" rows={3} maxLength={500} value={reason} onChange={(e) => setReason(e.target.value)} />
          </Field>
          <div className="row row--end">
            <Button type="button" onClick={onClose}>{t('Cancel')}</Button>
            <Button type="submit" variant="danger">{t('Suspend')}</Button>
          </div>
        </form>
      )}
    </Dialog>
  );
}
