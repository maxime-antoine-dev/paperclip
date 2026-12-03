import { useState, type ReactNode } from 'react';
import { Download } from 'lucide-react';
import { acceptTerms } from '../server/account.ts';
import { errorText } from '../server/client.ts';
import { legalLinks } from '../pages/LegalPage.tsx';
import { DeleteAccount } from '../pages/SettingsPage.tsx';
import { t } from '../lib/i18n.ts';
import { useSession } from '../lib/session.tsx';
import { Button, Logo } from './ui.tsx';

/**
 * Before anything else, a signed-in person accepts the server's terms once, and again when
 * they change (lot 7). Whatever way they signed up (password, link, GitHub, an AI app), the
 * acceptance is recorded by the server. Someone who will not accept them can still take their
 * data and delete their account from here (lot 13), as the API allows.
 */
export function TermsGate({ children }: { children: ReactNode }) {
  const { me, config, refresh, signOut } = useSession();
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState('');
  const terms = config?.terms;
  if (!me || me.termsAccepted || !terms) return <>{children}</>;
  const links = legalLinks(terms);

  async function accept() {
    setBusy(true);
    setError('');
    try {
      await acceptTerms(terms!.version);
      await refresh();
    } catch (e) {
      setError(errorText(e));
    } finally {
      setBusy(false);
    }
  }

  return (
    <main className="auth">
      <div className="auth__card form">
        <span className="auth__brand"><Logo size={36} /><span>paperclip</span></span>
        <h1>{t('Before you go on')}</h1>
        <p>{t('{operator} runs this server, and asks everyone who uses it to accept its terms of use and its privacy policy.', { operator: terms.operator })}</p>
        <p className="row">
          <a href={links.terms} target="_blank" rel="noopener">{t('Terms of use')}</a>
          <a href={links.privacy} target="_blank" rel="noopener">{t('Privacy policy')}</a>
        </p>
        {error && <p className="form-error" role="alert">{error}</p>}
        <Button variant="primary" disabled={busy} onClick={() => void accept()}>{t('I accept')}</Button>
        <Button variant="ghost" disabled={busy} onClick={() => void signOut()}>{t('Sign out')}</Button>
        <section className="terms-gate__leave" aria-labelledby="terms-leave">
          <h2 id="terms-leave">{t('If you do not accept them')}</h2>
          <p className="muted">{t('You can still download every project you own, as JSON, and delete your account.')}</p>
          <div><a className="btn" href="/api/me/export"><Download size={16} /> {t('Export everything')}</a></div>
          <DeleteAccount />
        </section>
      </div>
    </main>
  );
}
