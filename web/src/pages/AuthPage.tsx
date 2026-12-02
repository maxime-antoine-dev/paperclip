import { useEffect, useState, type FormEvent } from 'react';
import { Link, Navigate, useNavigate, useSearchParams } from 'react-router';
import { Mail } from 'lucide-react';
import { authClient, authError, useSession } from '../lib/session.tsx';
import { t } from '../lib/i18n.ts';
import { Button, Field, Logo, Spinner } from '../components/ui.tsx';
import { oauthRequest } from './ConsentPage.tsx';
import { legalLinks } from './LegalPage.tsx';
import { acceptTerms } from '../server/account.ts';

type Sent = null | { kind: 'link' | 'reset' | 'verify'; email: string };

/** Sign in or create an account: password, an emailed link, or GitHub / Google. */
export function AuthPage({ mode }: { mode: 'signin' | 'signup' }) {
  const { status, config, refresh } = useSession();
  const [params] = useSearchParams();
  const navigate = useNavigate();
  const next = safeNext(params.get('next'));
  const [email, setEmail] = useState(params.get('email') ?? '');
  const [password, setPassword] = useState('');
  const [name, setName] = useState('');
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState('');
  const [sent, setSent] = useState<Sent>(null);
  const [accepted, setAccepted] = useState(false);
  // An AI app sent the person here to sign in (lot 3): once signed in, its request resumes,
  // and every way of signing in (a link, GitHub) comes back to this same address.
  const [oauth] = useState(() => oauthRequest(location.search));

  // A published piece (/a/…, lot 5's pieces for friends) is a page of the API, not of the app: load it.
  const serverPage = next.startsWith('/a/');
  useEffect(() => {
    if (status === 'signed-in' && oauth) location.assign(oauth.continueUrl);
    else if (status === 'signed-in' && serverPage) location.replace(next);
  }, [status, oauth, serverPage, next]);

  if (status === 'signed-in') return oauth || serverPage ? <div className="center"><Spinner label={t('Continuing')} /></div> : <Navigate to={next} replace />;

  const callbackURL = oauth ? `${location.origin}${location.pathname}${location.search}` : `${location.origin}${next}`;
  const qs = oauth ? location.search.slice(1) : new URLSearchParams({ ...(next !== '/' ? { next } : {}), ...(email ? { email } : {}) }).toString();

  async function run(fn: () => Promise<string | null>) {
    setBusy(true);
    setError('');
    try {
      const err = await fn();
      if (err) setError(err);
    } catch {
      setError(t('No connection to the server.'));
    } finally {
      setBusy(false);
    }
  }

  function submit(e: FormEvent) {
    e.preventDefault();
    run(async () => {
      if (mode === 'signup') {
        if (config?.terms && !accepted) return t('Accept the terms of use and the privacy policy to create an account.');
        const r = await authClient.signUp.email({ email, password, name: name.trim() || email.split('@')[0], callbackURL });
        const err = authError(r);
        if (err) return err;
        if (config?.emailVerification) { setSent({ kind: 'verify', email }); return null; }
        // Signed in at once: the acceptance is recorded now (lot 7). Otherwise the app asks after the first sign-in.
        if (config?.terms) await acceptTerms(config.terms.version).catch(() => undefined);
      } else {
        const r = await authClient.signIn.email({ email, password, callbackURL });
        if (r.error?.status === 403) { setSent({ kind: 'verify', email }); return null; }
        const err = authError(r);
        if (err) return err;
      }
      if (oauth) { location.assign(oauth.continueUrl); return null; }
      if (serverPage) { location.assign(next); return null; }
      await refresh();
      navigate(next, { replace: true });
      return null;
    });
  }

  const sendLink = () => run(async () => {
    if (!email) return t('Enter your email first.');
    const err = authError(await authClient.signIn.magicLink({ email, callbackURL }));
    if (!err) setSent({ kind: 'link', email });
    return err;
  });

  const sendReset = () => run(async () => {
    if (!email) return t('Enter your email first.');
    const err = authError(await authClient.requestPasswordReset({ email, redirectTo: `${location.origin}/reset-password` }));
    if (!err) setSent({ kind: 'reset', email });
    return err;
  });

  return (
    <main className="auth">
      <div className="auth__card">
        <Link to="/" className="auth__brand"><Logo size={36} /><span>paperclip</span></Link>
        {sent ? (
          <div className="form">
            <h1>{t('Check your inbox')}</h1>
            <p>
              {sent.kind === 'link' && <>{t('We sent a sign-in link to')} <strong>{sent.email}</strong>. {t('It works once, for 15 minutes.')}</>}
              {sent.kind === 'reset' && <>{t('If an account exists for')} <strong>{sent.email}</strong>, {t('we sent a link to choose a new password.')}</>}
              {sent.kind === 'verify' && <>{t('Confirm')} <strong>{sent.email}</strong> {t('with the link we sent, then come back.')}</>}
            </p>
            {config?.emailDelivery === 'console' && <ConsoleMailNote />}
            <Button onClick={() => setSent(null)}>{t('Back')}</Button>
          </div>
        ) : (
          <form className="form" onSubmit={submit} noValidate>
            <h1>{mode === 'signin' ? t('Sign in') : t('Create your account')}</h1>
            {oauth && <p className="callout callout--accent">{t('An AI app asks to connect to your paperclip account. Sign in first; you will then see what it asks for.')}</p>}
            {mode === 'signup' && config?.signup === 'invite-only' && (
              <p className="callout">{t('This server creates accounts for invited people only. Use the address your invitation was sent to.')}</p>
            )}
            {mode === 'signup' && (
              <Field label={t('Name')} htmlFor="a-name">
                <input id="a-name" autoComplete="name" value={name} onChange={(e) => setName(e.target.value)} placeholder={t('How collaborators see you')} />
              </Field>
            )}
            <Field label={t('Email')} htmlFor="a-email">
              <input id="a-email" type="email" autoComplete="email" required value={email} onChange={(e) => setEmail(e.target.value)} />
            </Field>
            <Field label={t('Password')} htmlFor="a-pass" hint={mode === 'signup' ? t('At least 8 characters.') : undefined}>
              <input id="a-pass" type="password" autoComplete={mode === 'signup' ? 'new-password' : 'current-password'} required minLength={8}
                value={password} onChange={(e) => setPassword(e.target.value)} />
            </Field>
            {mode === 'signup' && config?.terms && (
              <label className="auth__accept">
                <input type="checkbox" checked={accepted} onChange={(e) => setAccepted(e.target.checked)} />
                <span>{t('I accept the')} <a href={legalLinks(config.terms).terms} target="_blank" rel="noopener">{t('terms of use')}</a> {t('and the')} <a href={legalLinks(config.terms).privacy} target="_blank" rel="noopener">{t('privacy policy')}</a>.</span>
              </label>
            )}
            {error && <p className="form-error" role="alert">{error}</p>}
            <Button type="submit" variant="primary" disabled={busy}>{mode === 'signin' ? t('Sign in') : t('Create account')}</Button>
            {mode === 'signin' && (
              <div className="row auth__links">
                <Button variant="ghost" size="sm" onClick={sendLink} disabled={busy}><Mail size={15} /> {t('Email me a sign-in link')}</Button>
                <Button variant="ghost" size="sm" onClick={sendReset} disabled={busy}>{t('Forgot your password?')}</Button>
              </div>
            )}
            {config && config.providers.length > 0 && (
              <>
                <div className="auth__or"><span>{t('or')}</span></div>
                {config.providers.map((p) => (
                  <Button key={p} disabled={busy} onClick={() => authClient.signIn.social({ provider: p, callbackURL })}>
                    {t('Continue with {provider}', { provider: p === 'github' ? 'GitHub' : 'Google' })}
                  </Button>
                ))}
              </>
            )}
            <p className="auth__switch">
              {mode === 'signin'
                ? <>{t('No account yet?')} <Link to={`/signup${qs ? `?${qs}` : ''}`}>{t('Create one')}</Link></>
                : <>{t('Already have an account?')} <Link to={`/signin${qs ? `?${qs}` : ''}`}>{t('Sign in')}</Link></>}
            </p>
          </form>
        )}
      </div>
    </main>
  );
}

export function ConsoleMailNote() {
  return (
    <p className="callout callout--warning">
      {t('This paperclip server has no email delivery set up: the message was printed in the terminal where the server runs.')}
    </p>
  );
}

/** Only same-site paths, so a crafted link cannot send people elsewhere after signing in. */
export function safeNext(v: string | null): string {
  return v && v.startsWith('/') && !v.startsWith('//') ? v : '/';
}
