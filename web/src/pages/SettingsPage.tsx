import { useEffect, useState, type FormEvent } from 'react';
import { useNavigate } from 'react-router';
import { useMutation } from '@tanstack/react-query';
import { Download, Monitor, Moon, Sun } from 'lucide-react';
import { AppHeader } from '../components/AppHeader.tsx';
import { Button, Dialog, Field, onRadioKeys, useToast } from '../components/ui.tsx';
import { authClient, authError, useSession } from '../lib/session.tsx';
import { getTheme, setTheme, type ThemeChoice } from '../lib/theme.ts';
import { LANGS, lang, setLang, t, tn, type Lang } from '../lib/i18n.ts';
import { isAppleDevice, isStandalone, promptInstall, useCanInstall } from '../lib/pwa.ts';
import { clearAll } from '../lib/storage.ts';
import { AiConnectionsCard, ConnectedAppsCard } from '../ai/AiSettings.tsx';
import { purgeDeletedProjects, useStorage } from '../server/account.ts';
import { errorText } from '../server/client.ts';
import { bytes } from '../lib/format.ts';
import { legalLinks } from './LegalPage.tsx';

export function SettingsPage() {
  const { me, refresh, config } = useSession();
  const toast = useToast();
  const canInstall = useCanInstall();
  const [name, setName] = useState(me?.name ?? '');
  const [theme, setThemeState] = useState<ThemeChoice>(getTheme());
  const [pw, setPw] = useState({ current: '', next: '' });
  const [error, setError] = useState<Record<string, string>>({});

  // /settings#ai, from the chat when no AI is connected yet.
  useEffect(() => {
    if (location.hash) document.getElementById(location.hash.slice(1))?.scrollIntoView({ block: 'start' });
  }, []);

  if (!me) return null;

  async function saveName(e: FormEvent) {
    e.preventDefault();
    const err = authError(await authClient.updateUser({ name: name.trim() }));
    if (err) setError({ name: err }); else { setError({}); await refresh(); toast(t('Name saved.')); }
  }

  async function changePassword(e: FormEvent) {
    e.preventDefault();
    const err = authError(await authClient.changePassword({ currentPassword: pw.current, newPassword: pw.next, revokeOtherSessions: true }));
    if (err) setError({ pw: err }); else { setError({}); setPw({ current: '', next: '' }); toast(t('Password changed. Other devices were signed out.')); }
  }

  const pickTheme = (t: ThemeChoice) => { setTheme(t); setThemeState(t); };

  return (
    <>
      <AppHeader />
      <main className="page page--narrow settings">
        <div className="page__head"><h1>{t('Settings')}</h1></div>
        <section className="card">
          <h2>{t('Profile')}</h2>
          <form className="form" onSubmit={saveName}>
            <Field label={t('Email')} htmlFor="s-email"><input id="s-email" value={me.email} readOnly /></Field>
            <Field label={t('Name')} htmlFor="s-name" hint={t("Shown to people you share projects with, and in each capsule's history.")}>
              <input id="s-name" value={name} maxLength={80} onChange={(e) => setName(e.target.value)} />
            </Field>
            {error.name && <p className="form-error" role="alert">{error.name}</p>}
            <div><Button type="submit" variant="primary" disabled={name.trim() === me.name}>{t('Save')}</Button></div>
          </form>
        </section>

        <section className="card">
          <h2>{t('Appearance')}</h2>
          <div className="seg" role="radiogroup" aria-label={t('Theme')} onKeyDown={onRadioKeys}>
            {([['system', t('System'), Monitor], ['light', t('Light'), Sun], ['dark', t('Dark'), Moon]] as const).map(([id, label, Icon]) => (
              <button key={id} type="button" role="radio" aria-checked={theme === id} tabIndex={theme === id ? 0 : -1} onClick={() => pickTheme(id)}>
                <Icon size={15} /> {label}
              </button>
            ))}
          </div>
          <Field label={t('Language')} htmlFor="s-lang" hint={t('The language of the interface, on this device. Each project has its own language for the piece, in its writing settings.')}>
            <select id="s-lang" value={lang} onChange={(e) => setLang(e.target.value as Lang)}>
              {LANGS.map((l) => <option key={l.id} value={l.id}>{l.label}</option>)}
            </select>
          </Field>
        </section>

        <AiConnectionsCard />
        <ConnectedAppsCard />

        <section className="card">
          <h2>{t('Install the app')}</h2>
          {isStandalone() ? <p className="muted">{t('paperclip is installed on this device.')}</p>
            : canInstall ? (
              <>
                <p className="muted">{t('Install paperclip as an app on this device: its own window, an icon in your dock or home screen, and it opens offline.')}</p>
                <div><Button variant="primary" onClick={promptInstall}><Download size={16} /> {t('Install paperclip')}</Button></div>
              </>
            ) : (
              <p className="muted">
                {isAppleDevice()
                  ? t('In Safari: on a Mac, File › Add to Dock. On an iPhone or iPad, Share › Add to Home Screen.')
                  : t('Open paperclip in Chrome or Edge, then use “Install” in the address bar or the browser menu.')}
              </p>
            )}
        </section>

        <section className="card">
          <h2>{t('Password')}</h2>
          <form className="form" onSubmit={changePassword}>
            <Field label={t('Current password')} htmlFor="s-pw1"><input id="s-pw1" type="password" autoComplete="current-password" value={pw.current} onChange={(e) => setPw({ ...pw, current: e.target.value })} /></Field>
            <Field label={t('New password')} htmlFor="s-pw2" hint={t('At least 8 characters.')}><input id="s-pw2" type="password" autoComplete="new-password" minLength={8} value={pw.next} onChange={(e) => setPw({ ...pw, next: e.target.value })} /></Field>
            {error.pw && <p className="form-error" role="alert">{error.pw}</p>}
            <div><Button type="submit" disabled={!pw.current || pw.next.length < 8}>{t('Change password')}</Button></div>
          </form>
        </section>

        <section className="card">
          <h2>{t('Your data')}</h2>
          <p className="muted">{t('Download every project you own, as JSON. Each project can also be exported on its own from its menu, and imported again.')}</p>
          <div><a className="btn" href="/api/me/export"><Download size={16} /> {t('Export everything')}</a></div>
          <StorageUse />
          {config?.terms && (
            <p className="muted">
              <a href={legalLinks(config.terms).terms}>{t('Terms of use')}</a>{' · '}<a href={legalLinks(config.terms).privacy}>{t('Privacy policy')}</a>
            </p>
          )}
        </section>

        <section className="card card--danger">
          <h2>{t('Delete your account')}</h2>
          <p className="muted">{t('Deletes your account and every project you own, for everyone they are shared with. This cannot be undone.')}</p>
          <DeleteAccount />
        </section>
        {config && <p className="muted settings__version">paperclip {config.version}</p>}
      </main>
    </>
  );
}

/**
 * What your account stores, against the server's quota (lot 7), and the deleted projects
 * that still count until they are removed for good (lot 12).
 */
function StorageUse() {
  const q = useStorage();
  const { config } = useSession();
  const toast = useToast();
  const [confirm, setConfirm] = useState(false);
  const purge = useMutation({
    mutationFn: purgeDeletedProjects,
    onSuccess: (n) => {
      setConfirm(false);
      toast(tn(n, '{n} deleted project was removed for good.', '{n} deleted projects were removed for good.'));
    },
    onError: (e: unknown) => toast(errorText(e)),
  });
  if (!q.data) return null;
  const { use, quota } = q.data;
  const share = quota ? Math.min(100, (100 * use.total) / quota) : null;
  return (
    <div className="storage">
      <p>
        {quota ? t('You use {used} of the {quota} this server gives each account.', { used: bytes(use.total), quota: bytes(quota) }) : t('You use {used}.', { used: bytes(use.total) })}
      </p>
      {share !== null && (
        <span className={share >= 90 ? 'storage__meter is-full' : 'storage__meter'} role="meter" aria-valuemin={0} aria-valuemax={100} aria-valuenow={Math.round(share)} aria-label={t('Storage used')}>
          <span style={{ width: `${share}%` }} />
        </span>
      )}
      <p className="muted">{t('Images {images} · source library {documents} · boards, their history, comments and AI chats {boards} · published pieces {published}.', {
        images: bytes(use.images), documents: bytes(use.documents), boards: bytes(use.boards), published: bytes(use.publications),
      })}</p>
      {use.deletedProjects > 0 && (
        <div className="row">
          <p className="grow">{tn(use.deletedProjects, '{n} project you deleted still holds {size}, until it is removed for good after {days} days.', '{n} projects you deleted still hold {size}, until they are removed for good after {days} days.', {
            size: bytes(use.deleted), days: config?.purgeAfterDays ?? 30,
          })}</p>
          <Button size="sm" variant="danger" onClick={() => setConfirm(true)}>{t('Remove them now')}</Button>
        </div>
      )}
      <Dialog open={confirm} onClose={() => setConfirm(false)} title={t('Remove your deleted projects for good?')}>
        <p>{t('Their boards, images, comments and published pages are removed from the server. This cannot be undone.')}</p>
        <div className="row row--end">
          <Button onClick={() => setConfirm(false)}>{t('Cancel')}</Button>
          <Button variant="danger-solid" disabled={purge.isPending} onClick={() => purge.mutate()}>{t('Remove for good')}</Button>
        </div>
      </Dialog>
    </div>
  );
}

/**
 * Deleting your account, behind a confirmation: in Settings, and on the terms screen for
 * someone who will not accept new terms (lot 13), which the API allows before accepting.
 */
export function DeleteAccount() {
  const { me, refresh } = useSession();
  const navigate = useNavigate();
  const [del, setDel] = useState({ open: false, confirm: '', password: '' });
  const [error, setError] = useState('');
  if (!me) return null;

  async function deleteAccount(e: FormEvent) {
    e.preventDefault();
    const err = authError(await authClient.deleteUser(del.password ? { password: del.password } : {}));
    if (err) { setError(err); return; }
    clearAll();
    await refresh();
    navigate('/signin');
  }

  if (!del.open) return <div><Button variant="danger" onClick={() => setDel({ ...del, open: true })}>{t('Delete my account…')}</Button></div>;
  return (
    <form className="form" onSubmit={deleteAccount}>
      <Field label={t('Type {email} to confirm', { email: me.email })} htmlFor="s-del"><input id="s-del" value={del.confirm} onChange={(e) => setDel({ ...del, confirm: e.target.value })} /></Field>
      <Field label={t('Password')} htmlFor="s-delpw" hint={t('Leave empty if you sign in with an email link or GitHub/Google.')}>
        <input id="s-delpw" type="password" autoComplete="current-password" value={del.password} onChange={(e) => setDel({ ...del, password: e.target.value })} />
      </Field>
      {error && <p className="form-error" role="alert">{error}</p>}
      <div className="row">
        <Button type="submit" variant="danger-solid" disabled={del.confirm !== me.email}>{t('Delete my account')}</Button>
        <Button onClick={() => { setDel({ open: false, confirm: '', password: '' }); setError(''); }}>{t('Cancel')}</Button>
      </div>
    </form>
  );
}
