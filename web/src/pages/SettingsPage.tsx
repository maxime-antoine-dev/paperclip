import { useEffect, useState, type FormEvent } from 'react';
import { Link, useNavigate } from 'react-router';
import { ArrowLeft, Download, Monitor, Moon, Sun } from 'lucide-react';
import { AppHeader } from '../components/AppHeader.tsx';
import { Button, Field, useToast } from '../components/ui.tsx';
import { authClient, authError, useSession } from '../lib/session.tsx';
import { getTheme, setTheme, type ThemeChoice } from '../lib/theme.ts';
import { isAppleDevice, isStandalone, promptInstall, useCanInstall } from '../lib/pwa.ts';
import { clearAll } from '../lib/storage.ts';
import { AiConnectionsCard, ConnectedAppsCard } from '../ai/AiSettings.tsx';

export function SettingsPage() {
  const { me, refresh, config } = useSession();
  const toast = useToast();
  const navigate = useNavigate();
  const canInstall = useCanInstall();
  const [name, setName] = useState(me?.name ?? '');
  const [theme, setThemeState] = useState<ThemeChoice>(getTheme());
  const [pw, setPw] = useState({ current: '', next: '' });
  const [del, setDel] = useState({ open: false, confirm: '', password: '' });
  const [error, setError] = useState<Record<string, string>>({});

  // /settings#ai, from the chat when no AI is connected yet.
  useEffect(() => {
    if (location.hash) document.getElementById(location.hash.slice(1))?.scrollIntoView({ block: 'start' });
  }, []);

  if (!me) return null;

  async function saveName(e: FormEvent) {
    e.preventDefault();
    const err = authError(await authClient.updateUser({ name: name.trim() }));
    if (err) setError({ name: err }); else { setError({}); await refresh(); toast('Name saved.'); }
  }

  async function changePassword(e: FormEvent) {
    e.preventDefault();
    const err = authError(await authClient.changePassword({ currentPassword: pw.current, newPassword: pw.next, revokeOtherSessions: true }));
    if (err) setError({ pw: err }); else { setError({}); setPw({ current: '', next: '' }); toast('Password changed. Other devices were signed out.'); }
  }

  async function deleteAccount(e: FormEvent) {
    e.preventDefault();
    const err = authError(await authClient.deleteUser(del.password ? { password: del.password } : {}));
    if (err) { setError({ del: err }); return; }
    clearAll();
    await refresh();
    navigate('/signin');
  }

  const pickTheme = (t: ThemeChoice) => { setTheme(t); setThemeState(t); };

  return (
    <>
      <AppHeader>
        <Link to="/" className="icon-btn back-link" aria-label="All projects"><ArrowLeft size={18} /></Link>
        <h1 className="project-title">Settings</h1>
      </AppHeader>
      <main className="page page--narrow settings">
        <section className="card">
          <h2>Profile</h2>
          <form className="form" onSubmit={saveName}>
            <Field label="Email" htmlFor="s-email"><input id="s-email" value={me.email} readOnly /></Field>
            <Field label="Name" htmlFor="s-name" hint="Shown to people you share projects with, and in each capsule's history.">
              <input id="s-name" value={name} maxLength={80} onChange={(e) => setName(e.target.value)} />
            </Field>
            {error.name && <p className="form-error">{error.name}</p>}
            <div><Button type="submit" variant="primary" disabled={name.trim() === me.name}>Save</Button></div>
          </form>
        </section>

        <section className="card">
          <h2>Appearance</h2>
          <div className="seg" role="radiogroup" aria-label="Theme">
            {([['system', 'System', Monitor], ['light', 'Light', Sun], ['dark', 'Dark', Moon]] as const).map(([id, label, Icon]) => (
              <button key={id} type="button" role="radio" aria-checked={theme === id} aria-pressed={theme === id} onClick={() => pickTheme(id)}>
                <Icon size={15} /> {label}
              </button>
            ))}
          </div>
        </section>

        <AiConnectionsCard />
        <ConnectedAppsCard />

        <section className="card">
          <h2>Install the app</h2>
          {isStandalone() ? <p className="muted">paperclip is installed on this device.</p>
            : canInstall ? (
              <>
                <p className="muted">Install paperclip as an app on this device: its own window, an icon in your dock or home screen, and it opens offline.</p>
                <div><Button variant="primary" onClick={promptInstall}><Download size={16} /> Install paperclip</Button></div>
              </>
            ) : (
              <p className="muted">
                {isAppleDevice()
                  ? 'In Safari: on a Mac, File › Add to Dock. On an iPhone or iPad, Share › Add to Home Screen.'
                  : 'Open paperclip in Chrome or Edge, then use “Install” in the address bar or the browser menu.'}
              </p>
            )}
        </section>

        <section className="card">
          <h2>Password</h2>
          <form className="form" onSubmit={changePassword}>
            <Field label="Current password" htmlFor="s-pw1"><input id="s-pw1" type="password" autoComplete="current-password" value={pw.current} onChange={(e) => setPw({ ...pw, current: e.target.value })} /></Field>
            <Field label="New password" htmlFor="s-pw2" hint="At least 8 characters."><input id="s-pw2" type="password" autoComplete="new-password" minLength={8} value={pw.next} onChange={(e) => setPw({ ...pw, next: e.target.value })} /></Field>
            {error.pw && <p className="form-error">{error.pw}</p>}
            <div><Button type="submit" disabled={!pw.current || pw.next.length < 8}>Change password</Button></div>
          </form>
        </section>

        <section className="card">
          <h2>Your data</h2>
          <p className="muted">Download every project you own, as JSON. Each project can also be exported on its own from its menu, and imported again.</p>
          <div><a className="btn" href="/api/me/export"><Download size={16} /> Export everything</a></div>
        </section>

        <section className="card card--danger">
          <h2>Delete your account</h2>
          <p className="muted">Deletes your account and every project you own, for everyone they are shared with. This cannot be undone.</p>
          {!del.open ? <div><Button variant="danger" onClick={() => setDel({ ...del, open: true })}>Delete my account…</Button></div> : (
            <form className="form" onSubmit={deleteAccount}>
              <Field label={`Type ${me.email} to confirm`} htmlFor="s-del"><input id="s-del" value={del.confirm} onChange={(e) => setDel({ ...del, confirm: e.target.value })} /></Field>
              <Field label="Password" htmlFor="s-delpw" hint="Leave empty if you sign in with an email link or GitHub/Google.">
                <input id="s-delpw" type="password" autoComplete="current-password" value={del.password} onChange={(e) => setDel({ ...del, password: e.target.value })} />
              </Field>
              {error.del && <p className="form-error">{error.del}</p>}
              <div className="row">
                <Button type="submit" variant="danger-solid" disabled={del.confirm !== me.email}>Delete my account</Button>
                <Button onClick={() => setDel({ open: false, confirm: '', password: '' })}>Cancel</Button>
              </div>
            </form>
          )}
        </section>
        {config && <p className="muted settings__version">paperclip {config.version}</p>}
      </main>
    </>
  );
}
