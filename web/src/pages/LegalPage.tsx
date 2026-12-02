import { Link } from 'react-router';
import { ArrowLeft } from 'lucide-react';
import { Logo, Spinner } from '../components/ui.tsx';
import { legalText } from '../legal/legal.ts';
import { bytes } from '../lib/format.ts';
import { lang, t } from '../lib/i18n.ts';
import { useSession } from '../lib/session.tsx';

/**
 * The server's terms of use or privacy policy (lot 7): the built-in text with the operator's
 * details, or a link to the operator's own page. Readable signed out.
 */
export function LegalPage({ which }: { which: 'terms' | 'privacy' }) {
  const { config } = useSession();
  if (!config) return <div className="center"><Spinner /></div>;
  const terms = config.terms;
  const own = which === 'terms' ? terms?.termsUrl : terms?.privacyUrl;
  if (!terms || own) {
    return (
      <main className="legal page page--narrow">
        <Link to="/" className="legal__brand"><Logo size={28} /><span>paperclip</span></Link>
        <h1>{which === 'terms' ? t('Terms of use') : t('Privacy policy')}</h1>
        {own
          ? <p><a href={own} rel="noopener">{t('Read them on the operator’s site.')}</a></p>
          : <p className="muted">{t('This server has no terms of its own: whoever runs it has not said who they are. Ask them.')}</p>}
      </main>
    );
  }
  const text = legalText(which, lang, {
    operator: terms.operator,
    contact: terms.email || t('the address of this site'),
    site: location.origin,
    quota: config.quota ? bytes(config.quota) : t('as much as the server allows'),
    purge: String(config.purgeAfterDays),
  });
  return (
    <main className="legal page page--narrow">
      <Link to="/" className="legal__brand"><ArrowLeft size={16} /><Logo size={28} /><span>paperclip</span></Link>
      <h1>{text.title}</h1>
      {text.sections.map((s) => (
        <section key={s.heading}>
          <h2>{s.heading}</h2>
          {s.paragraphs.map((p, i) => <p key={i}>{p}</p>)}
        </section>
      ))}
      <p className="muted legal__version">{t('Version {version}.', { version: terms.version })}{' '}
        <Link to={which === 'terms' ? '/privacy' : '/terms'}>{which === 'terms' ? t('Privacy policy') : t('Terms of use')}</Link>
      </p>
    </main>
  );
}

/** Where the terms and the privacy policy are: the app's pages, or the operator's own. */
export function legalLinks(terms: { termsUrl: string | null; privacyUrl: string | null }) {
  return { terms: terms.termsUrl ?? '/terms', privacy: terms.privacyUrl ?? '/privacy' };
}
