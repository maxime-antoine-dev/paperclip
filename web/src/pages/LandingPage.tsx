import { Link } from 'react-router';
import { BookOpen, Bot, Globe, LayoutGrid, PenLine } from 'lucide-react';
import { Logo } from '../components/ui.tsx';
import { t } from '../lib/i18n.ts';
import { useSession } from '../lib/session.tsx';
import { legalLinks } from './LegalPage.tsx';

/**
 * What a signed-out visitor sees at / (lot 7): what paperclip is, how to get in, the terms,
 * and the source code, which the AGPL asks a public server to offer.
 */
export function LandingPage() {
  const { config } = useSession();
  const terms = config?.terms;
  const links = terms && legalLinks(terms);
  const features = [
    { icon: <LayoutGrid size={20} />, text: t('A board of capsules: quotes, facts, data and ideas, sorted by topic, each marked from idea to written.') },
    { icon: <BookOpen size={20} />, text: t('A library of your sources and their documents, cited where you use them.') },
    { icon: <Bot size={20} />, text: t('Work on it from ChatGPT or Claude: they read your boards and sources, add material, pictures and charts, and write and lay out the piece with you.') },
    { icon: <PenLine size={20} />, text: t('Write the piece beside the board, laid out as you like, and export it to Word, PDF or Markdown.') },
    { icon: <Globe size={20} />, text: t('Work on it with others, and publish the finished piece at a link, with interactive charts.') },
  ];
  return (
    <main className="landing">
      <header className="landing__head">
        <span className="landing__brand"><Logo size={32} /><span>paperclip</span></span>
        <Link className="btn btn--sm" to="/signin">{t('Sign in')}</Link>
      </header>
      <section className="landing__hero">
        <h1>{t('Gather what you need to write, then write it.')}</h1>
        <p className="landing__lead">{t('Collect the material for a piece of writing, sort it by topic, track what is written, and share it.')}</p>
        <div className="row">
          {config?.signup === 'invite-only'
            ? <p className="muted">{t('This server creates accounts for invited people only.')}</p>
            : <Link className="btn btn--primary" to="/signup">{t('Create an account')}</Link>}
          <Link className="btn" to="/signin">{t('Sign in')}</Link>
        </div>
      </section>
      <ul className="landing__features">
        {features.map((f) => <li key={f.text}>{f.icon}<span>{f.text}</span></li>)}
      </ul>
      <footer className="landing__foot">
        {terms && <span>{t('Run by {operator}.', { operator: terms.operator })}</span>}
        {links && <a href={links.terms}>{t('Terms of use')}</a>}
        {links && <a href={links.privacy}>{t('Privacy policy')}</a>}
        {config && <a href={config.sourceUrl} rel="noopener">{t('Source code (AGPL)')}</a>}
      </footer>
    </main>
  );
}
