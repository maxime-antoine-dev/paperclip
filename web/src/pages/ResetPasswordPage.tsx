import { useState, type FormEvent } from 'react';
import { Link, useSearchParams } from 'react-router';
import { authClient, authError } from '../lib/session.tsx';
import { Button, Field, Logo } from '../components/ui.tsx';
import { t } from '../lib/i18n.ts';

export function ResetPasswordPage() {
  const [params] = useSearchParams();
  const token = params.get('token');
  const [password, setPassword] = useState('');
  const [error, setError] = useState(params.get('error') ? t('This link has expired or was already used. Ask for a new one.') : '');
  const [done, setDone] = useState(false);
  const [busy, setBusy] = useState(false);

  async function submit(e: FormEvent) {
    e.preventDefault();
    if (!token) return;
    setBusy(true);
    const err = authError(await authClient.resetPassword({ newPassword: password, token }).catch(() => ({ error: { message: t('No connection to the server.') } })));
    setBusy(false);
    if (err) setError(err); else setDone(true);
  }

  return (
    <main className="auth">
      <div className="auth__card">
        <Link to="/" className="auth__brand"><Logo size={36} /><span>paperclip</span></Link>
        {done ? (
          <div className="form">
            <h1>{t('Password changed')}</h1>
            <Link className="btn btn--primary" to="/signin">{t('Sign in')}</Link>
          </div>
        ) : (
          <form className="form" onSubmit={submit}>
            <h1>{t('Choose a new password')}</h1>
            {!token && <p className="form-error">{t('This page needs the link from the email.')}</p>}
            <Field label={t('New password')} htmlFor="r-pass" hint={t('At least 8 characters.')}>
              <input id="r-pass" type="password" autoComplete="new-password" minLength={8} required value={password} onChange={(e) => setPassword(e.target.value)} />
            </Field>
            {error && <p className="form-error" role="alert">{error}</p>}
            <Button type="submit" variant="primary" disabled={busy || !token}>{t('Save the new password')}</Button>
          </form>
        )}
      </div>
    </main>
  );
}
