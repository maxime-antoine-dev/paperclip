import { useEffect, useState } from 'react';
import { Link, useNavigate, useParams } from 'react-router';
import { AppHeader } from '../components/AppHeader.tsx';
import { Button, Spinner } from '../components/ui.tsx';
import { api, errorText } from '../lib/api.ts';
import { useSession } from '../lib/session.tsx';

type Invite = { email: string; role: 'editor' | 'viewer'; status: 'pending' | 'accepted' | 'revoked' | 'expired'; project: { id: string; title: string }; invitedBy: string | null };

/** /invite/<token>: the page an invitation email opens. */
export function InvitePage() {
  const { token } = useParams();
  const { status, me, signOut } = useSession();
  const navigate = useNavigate();
  const [inv, setInv] = useState<Invite | null>(null);
  const [error, setError] = useState('');
  const [busy, setBusy] = useState(false);

  useEffect(() => {
    api<Invite>(`/api/invites/${token}`).then(setInv).catch((e) => setError(errorText(e)));
  }, [token]);

  async function accept() {
    setBusy(true);
    setError('');
    try {
      const r = await api<{ projectId: string }>(`/api/invites/${token}/accept`, { method: 'POST' });
      navigate(`/p/${r.projectId}`, { replace: true });
    } catch (e) {
      setError(errorText(e));
      setBusy(false);
    }
  }

  const here = `/invite/${token}`;
  const wrongAccount = me && inv && me.email.toLowerCase() !== inv.email.toLowerCase();

  return (
    <>
      <AppHeader />
      <main className="center invite">
        {!inv && !error && <Spinner />}
        {!inv && error && <><h1>Invitation unavailable</h1><p className="muted">{error}</p><Link className="btn" to="/">Go to paperclip</Link></>}
        {inv && (
          <div className="invite__card">
            <p className="muted">{inv.invitedBy ?? 'Someone'} invited you to {inv.role === 'editor' ? 'edit' : 'view'}</p>
            <h1>{inv.project.title}</h1>
            {inv.status !== 'pending' ? (
              <>
                <p className="muted">This invitation was {inv.status}.</p>
                {inv.status === 'accepted' && <Link className="btn btn--primary" to={`/p/${inv.project.id}`}>Open the project</Link>}
              </>
            ) : status === 'loading' ? <Spinner /> : status === 'signed-out' ? (
              <>
                <p>Sign in or create an account with <strong>{inv.email}</strong> to open it.</p>
                <div className="row">
                  <Link className="btn btn--primary" to={`/signup?next=${encodeURIComponent(here)}&email=${encodeURIComponent(inv.email)}`}>Create an account</Link>
                  <Link className="btn" to={`/signin?next=${encodeURIComponent(here)}&email=${encodeURIComponent(inv.email)}`}>Sign in</Link>
                </div>
              </>
            ) : wrongAccount ? (
              <>
                <p>This invitation was sent to <strong>{inv.email}</strong>. You are signed in as <strong>{me!.email}</strong>.</p>
                <Button onClick={async () => { await signOut(); navigate(`/signin?next=${encodeURIComponent(here)}&email=${encodeURIComponent(inv.email)}`); }}>
                  Sign in as {inv.email}
                </Button>
              </>
            ) : (
              <Button variant="primary" onClick={accept} disabled={busy}>Accept and open</Button>
            )}
            {inv && error && <p className="form-error" role="alert">{error}</p>}
          </div>
        )}
      </main>
    </>
  );
}
