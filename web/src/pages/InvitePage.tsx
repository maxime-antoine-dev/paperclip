import { useMutation, useQuery } from '@tanstack/react-query';
import { Link, useNavigate, useParams } from 'react-router';
import { AppHeader } from '../components/AppHeader.tsx';
import { Button, Spinner } from '../components/ui.tsx';
import { client, unwrap, errorText } from '../server/client.ts';
import { keys } from '../server/query-client.ts';
import { useSession } from '../lib/session.tsx';
import { t } from '../lib/i18n.ts';

/** What became of an invitation that is no longer pending. */
const STATUS_LINE: Record<string, string> = {
  accepted: t('This invitation was accepted.'),
  revoked: t('This invitation was revoked.'),
  expired: t('This invitation was expired.'),
};

/** /invite/<token>: the page an invitation email opens. */
export function InvitePage() {
  const { token } = useParams();
  const { status, me, signOut } = useSession();
  const navigate = useNavigate();
  const path = { params: { path: { token: token! } } };
  const invite = useQuery({ queryKey: keys.invite(token!), queryFn: () => unwrap(client.GET('/api/invites/{token}', path)) });
  const accepting = useMutation({
    mutationFn: () => unwrap(client.POST('/api/invites/{token}/accept', path)),
    onSuccess: (r) => navigate(`/p/${r.projectId}`, { replace: true }),
  });
  const accept = () => accepting.mutate();
  const inv = invite.data ?? null;
  const failure = invite.error ?? accepting.error;
  const error = failure ? errorText(failure) : '';
  // Stays busy after success, while the project opens.
  const busy = accepting.isPending || accepting.isSuccess;

  const here = `/invite/${token}`;
  const wrongAccount = me && inv && me.email.toLowerCase() !== inv.email.toLowerCase();

  return (
    <>
      <AppHeader />
      <main className="center invite">
        {!inv && !error && <Spinner />}
        {!inv && error && <><h1>{t('Invitation unavailable')}</h1><p className="muted">{error}</p><Link className="btn" to="/">{t('Go to paperclip')}</Link></>}
        {inv && (
          <div className="invite__card">
            <p className="muted">{inv.role === 'editor' ? t('{name} invited you to edit', { name: inv.invitedBy ?? t('Someone') }) : t('{name} invited you to view', { name: inv.invitedBy ?? t('Someone') })}</p>
            <h1>{inv.project.title}</h1>
            {inv.status !== 'pending' ? (
              <>
                <p className="muted">{STATUS_LINE[inv.status]}</p>
                {inv.status === 'accepted' && <Link className="btn btn--primary" to={`/p/${inv.project.id}`}>{t('Open the project')}</Link>}
              </>
            ) : status === 'loading' ? <Spinner /> : status === 'signed-out' ? (
              <>
                <p>{t('Sign in or create an account with')} <strong>{inv.email}</strong> {t('to open it.')}</p>
                <div className="row">
                  <Link className="btn btn--primary" to={`/signup?next=${encodeURIComponent(here)}&email=${encodeURIComponent(inv.email)}`}>{t('Create an account')}</Link>
                  <Link className="btn" to={`/signin?next=${encodeURIComponent(here)}&email=${encodeURIComponent(inv.email)}`}>{t('Sign in')}</Link>
                </div>
              </>
            ) : wrongAccount ? (
              <>
                <p>{t('This invitation was sent to')} <strong>{inv.email}</strong>. {t('You are signed in as')} <strong>{me!.email}</strong>.</p>
                <Button onClick={async () => { await signOut(); navigate(`/signin?next=${encodeURIComponent(here)}&email=${encodeURIComponent(inv.email)}`); }}>
                  {t('Sign in as {email}', { email: inv.email })}
                </Button>
              </>
            ) : (
              <Button variant="primary" onClick={accept} disabled={busy}>{t('Accept and open')}</Button>
            )}
            {inv && error && <p className="form-error" role="alert">{error}</p>}
          </div>
        )}
      </main>
    </>
  );
}
