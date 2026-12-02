import { useEffect, useState } from 'react';
import { Link } from 'react-router';
import { Button, Logo, Spinner } from '../components/ui.tsx';
import { authClient, useSession } from '../lib/session.tsx';
import { t } from '../lib/i18n.ts';

type PublicClient = { client_name?: string; client_uri?: string };

/**
 * /consent: an AI app (Claude, ChatGPT...) asks to act on your account over MCP (lot 3).
 * Better Auth sends people here, signed in, with the app's request signed in the address;
 * the answer goes back with that signed request, and the app learns it from the redirect.
 */
export function ConsentPage() {
  const { me } = useSession();
  const params = new URLSearchParams(location.search);
  const clientId = params.get('client_id') ?? '';
  const back = hostOf(params.get('redirect_uri'));
  const [app, setApp] = useState<PublicClient | null>(null);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState('');

  useEffect(() => {
    if (!clientId) return;
    authClient.$fetch<PublicClient>('/oauth2/public-client', { method: 'GET', query: { client_id: clientId } })
      .then((r) => { if (r.data) setApp(r.data); else setError(t('This app is not registered here, or no longer is.')); })
      .catch(() => setError(t('No connection to the server.')));
  }, [clientId]);

  async function answer(accept: boolean) {
    setBusy(true);
    setError('');
    const r = await authClient.$fetch<{ url: string }>('/oauth2/consent', { method: 'POST', body: { accept, oauth_query: location.search.slice(1) } })
      .catch(() => null);
    if (r?.data?.url) { location.assign(r.data.url); return; }
    setBusy(false);
    setError(r?.error?.message || (r ? t('This request has expired. Start again from the app.') : t('No connection to the server.')));
  }

  const name = app?.client_name || t('An app');
  return (
    <main className="auth">
      <div className="auth__card">
        <Link to="/" className="auth__brand"><Logo size={36} /><span>paperclip</span></Link>
        {!clientId || !params.has('sig') ? (
          <div className="form">
            <h1>{t('Nothing to approve')}</h1>
            <p className="muted">{t('This page opens when an AI app asks to connect to your account.')}</p>
          </div>
        ) : !app && !error ? <div className="center"><Spinner /></div> : (
          <div className="form">
            <h1>{t('Connect {name} to paperclip?', { name })}</h1>
            <p>
              <strong>{name}</strong>{back ? <> ({t('from')} <strong>{back}</strong>)</> : null}{' '}
              {me ? t('asks to use your account, {email}. It will be able to:', { email: me.email }) : t('asks to use your account. It will be able to:')}
            </p>
            <ul className="consent__list">
              <li>{t('read your projects, their boards and your source library;')}</li>
              <li>{t('change the boards you can edit, add sources to your library and create projects, as you.')}</li>
            </ul>
            <p className="muted">
              {t("Its changes show in each capsule's history as made by {name}. Connect only an app you added yourself. You can disconnect it at any time in Settings › AI apps.", { name })}
            </p>
            {error && <p className="form-error" role="alert">{error}</p>}
            <div className="row">
              <Button variant="primary" disabled={busy || !app} onClick={() => answer(true)}>{t('Allow')}</Button>
              <Button disabled={busy} onClick={() => answer(false)}>{t('Deny')}</Button>
            </div>
          </div>
        )}
      </div>
    </main>
  );
}

function hostOf(url: string | null): string {
  try { return url ? new URL(url).host : ''; } catch { return ''; }
}

/**
 * The OAuth request of an AI app that sent someone to sign in (/signin?client_id=…&sig=…),
 * or null. Once signed in, `continueUrl` resumes it: Better Auth then asks for consent.
 */
export function oauthRequest(search: string): { continueUrl: string } | null {
  const p = new URLSearchParams(search);
  if (!p.has('client_id') || !p.has('sig')) return null;
  // The signature and its bookkeeping belong to this page's address, not to the request;
  // prompt=login would only send the person back here.
  for (const k of ['sig', 'exp', 'ba_iat', 'ba_param', 'ba_pl']) p.delete(k);
  if (p.get('prompt') === 'login') p.delete('prompt');
  return { continueUrl: `/api/auth/oauth2/authorize?${p.toString()}` };
}
