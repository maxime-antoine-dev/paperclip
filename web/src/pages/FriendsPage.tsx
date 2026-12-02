// Friends (lot 5): ask someone by address or from your projects, answer requests, see your
// friends, and read what they shared. A friend sees your sources (not the hidden ones, not
// your notes or documents) and the pieces you publish for friends; nothing else of yours.

import { useState, type FormEvent } from 'react';
import { Link } from 'react-router';
import { ArrowLeft, BookOpen, Check, Globe, UserPlus, Users, X } from 'lucide-react';
import { AppHeader } from '../components/AppHeader.tsx';
import { Avatar, Button, Field, IconButton, Spinner, useToast } from '../components/ui.tsx';
import { ago } from '../lib/format.ts';
import { lang, t } from '../lib/i18n.ts';
import { errorText } from '../server/client.ts';
import { acceptFriend, askFriend, dropRequest, unfriend, useFriendArticles, useFriends, type FriendsState } from '../server/friends.ts';

const day = (iso: string) => new Date(iso).toLocaleDateString(lang, { day: 'numeric', month: 'long', year: 'numeric' });

export function FriendsPage() {
  const toast = useToast();
  const friends = useFriends();
  const articles = useFriendArticles();
  const [email, setEmail] = useState('');
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState('');

  async function act(run: () => Promise<FriendsState>, done?: string) {
    setBusy(true);
    setError('');
    try {
      await run();
      if (done) toast(done);
    } catch (e) {
      setError(errorText(e));
    } finally {
      setBusy(false);
    }
  }

  function ask(e: FormEvent) {
    e.preventDefault();
    const to = email.trim();
    void act(async () => {
      const r = await askFriend({ email: to });
      setEmail('');
      return r;
    }, t('Request sent to {name}.', { name: to }));
  }

  const data = friends.data;
  return (
    <>
      <AppHeader>
        <Link to="/" className="icon-btn back-link" aria-label={t('All projects')}><ArrowLeft size={18} /></Link>
        <h1 className="project-title">{t('Friends')}</h1>
      </AppHeader>
      <main className="page page--narrow friends">
        {!data ? (
          friends.error ? <p className="form-error">{errorText(friends.error)}</p> : <div className="center"><Spinner label={t('Loading')} /></div>
        ) : (
          <>
            {data.incoming.length > 0 && (
              <section className="card">
                <h2>{t('Asking to be your friend')}</h2>
                <ul className="people">
                  {data.incoming.map((r) => (
                    <li key={r.id}>
                      <Avatar name={r.from.name} email={r.from.email} size={32} />
                      <span className="people__who"><strong>{r.from.name || r.from.email}</strong><span className="muted">{r.from.email} · {ago(r.createdAt)}</span></span>
                      <Button size="sm" variant="primary" disabled={busy} onClick={() => void act(() => acceptFriend(r.id), t('You and {name} are friends.', { name: r.from.name || r.from.email }))}>
                        <Check size={15} /> {t('Accept')}
                      </Button>
                      <IconButton label={t('Decline {name}', { name: r.from.name || r.from.email })} disabled={busy} onClick={() => void act(() => dropRequest(r.id))}><X size={16} /></IconButton>
                    </li>
                  ))}
                </ul>
              </section>
            )}

            <section className="card">
              <h2>{t('Add a friend')}</h2>
              <p className="muted">
                {t('Friends see your sources, except the ones marked')} <em>{t('Hide from friends')}</em>{t(', and never your notes or documents.')}{' '}
                {t('They read the pieces you publish for friends. They see a project of yours only if you invite them to it.')}
              </p>
              <form className="form" onSubmit={ask}>
                <Field label={t('Their email address')} htmlFor="f-email" hint={t('They see your request once they sign in with this address. Nobody is told whether an address has an account.')}>
                  <div className="row">
                    <input id="f-email" className="grow" type="email" autoComplete="off" value={email} onChange={(e) => setEmail(e.target.value)} />
                    <Button type="submit" variant="primary" disabled={busy || !email.trim()}><UserPlus size={16} /> {t('Ask')}</Button>
                  </div>
                </Field>
              </form>
              {data.suggestions.length > 0 && (
                <>
                  <h3>{t('From your projects')}</h3>
                  <ul className="people">
                    {data.suggestions.map((p) => (
                      <li key={p.id}>
                        <Avatar name={p.name} size={32} />
                        <span className="people__who"><strong>{p.name}</strong></span>
                        <Button size="sm" disabled={busy} onClick={() => void act(() => askFriend({ userId: p.id }), t('Request sent to {name}.', { name: p.name }))}><UserPlus size={15} /> {t('Ask')}</Button>
                      </li>
                    ))}
                  </ul>
                </>
              )}
              {error && <p className="form-error" role="alert">{error}</p>}
            </section>

            <section className="card">
              <h2>{t('Your friends')}{data.friends.length ? <span className="page__count">{data.friends.length}</span> : null}</h2>
              {data.friends.length === 0 ? <p className="muted">{t('No friends yet.')}</p> : (
                <ul className="people">
                  {data.friends.map((f) => (
                    <li key={f.id}>
                      <Avatar name={f.name} email={f.email} size={32} />
                      <span className="people__who"><strong>{f.name || f.email}</strong><span className="muted">{f.email} · {t('friends since {date}', { date: day(f.since) })}</span></span>
                      <Link className="btn btn--sm btn--ghost" to={`/library?friend=${encodeURIComponent(f.id)}`}><BookOpen size={15} /> <span className="hide-sm">{t('Sources')}</span></Link>
                      <IconButton label={t('Stop being friends with {name}', { name: f.name || f.email })} disabled={busy}
                        onClick={() => { if (confirm(t("Stop being friends with {name}? You no longer see each other's sources or the pieces you shared with friends.", { name: f.name || f.email }))) void act(() => unfriend(f.id)); }}>
                        <X size={16} />
                      </IconButton>
                    </li>
                  ))}
                </ul>
              )}
              {data.outgoing.length > 0 && (
                <>
                  <h3>{t('Waiting for an answer')}</h3>
                  <ul className="people">
                    {data.outgoing.map((r) => (
                      <li key={r.id}>
                        <Avatar name={r.to.includes('@') ? '' : r.to} email={r.to.includes('@') ? r.to : undefined} size={32} />
                        <span className="people__who"><strong>{r.to}</strong><span className="muted">{t('Asked {when}', { when: ago(r.createdAt) })}</span></span>
                        <IconButton label={t('Cancel the request to {name}', { name: r.to })} disabled={busy} onClick={() => void act(() => dropRequest(r.id), t('Request cancelled.'))}><X size={16} /></IconButton>
                      </li>
                    ))}
                  </ul>
                </>
              )}
            </section>

            <section className="card">
              <h2>{t('Shared by your friends')}</h2>
              {!articles.data ? <div className="center"><Spinner label={t('Loading')} /></div>
                : articles.data.length === 0 ? <p className="muted">{t('Pieces your friends publish for their friends, or publicly, show here.')}</p> : (
                  <ul className="articles">
                    {articles.data.map((a) => (
                      <li key={a.url}>
                        <a className="articles__title" href={a.url}>{a.title}</a>
                        {a.description && <p className="articles__desc">{a.description}</p>}
                        <p className="muted">
                          {a.audience === 'public' ? <Globe size={13} aria-label={t('Public')} /> : <Users size={13} aria-label={t('For friends')} />} {a.author.name} · {t('{n} min read', { n: a.minutes })} ·{' '}
                          {a.updatedAt.slice(0, 10) !== a.publishedAt.slice(0, 10) ? t('updated {date}', { date: day(a.updatedAt) }) : day(a.publishedAt)}
                        </p>
                      </li>
                    ))}
                  </ul>
                )}
            </section>
          </>
        )}
      </main>
    </>
  );
}
