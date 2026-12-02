// The search across projects (lot 6): words and #tags, in every project you are a member
// of. A hit opens its project with the capsule open.

import { useEffect, useState, type FormEvent } from 'react';
import { Link, useSearchParams } from 'react-router';
import { ArrowLeft, Search } from 'lucide-react';
import { KINDS } from '@paperclip/core/model';
import { AppHeader } from '../components/AppHeader.tsx';
import { KindBadge, Spinner, StatusSwatch } from '../components/ui.tsx';
import { capsuleDate } from '../lib/format.ts';
import { t, tn } from '../lib/i18n.ts';
import { errorText } from '../server/client.ts';
import { useSearch, type SearchHit } from '../server/search.ts';

const KIND_LABEL: Record<string, string> = Object.fromEntries(KINDS.map((k) => [k.id, k.label]));

export function SearchPage() {
  const [params, setParams] = useSearchParams();
  const q = params.get('q') ?? '';
  const [text, setText] = useState(q);
  useEffect(() => setText(q), [q]);
  const search = useSearch(q);

  function submit(e: FormEvent) {
    e.preventDefault();
    const next = text.trim();
    setParams(next ? { q: next } : {}, { replace: Boolean(q) });
  }

  // Hits by project, in the order they came (most recently changed project first).
  const groups: { id: string; title: string; hits: SearchHit[] }[] = [];
  for (const h of search.data?.hits ?? []) {
    if (groups.at(-1)?.id !== h.project.id) groups.push({ id: h.project.id, title: h.project.title, hits: [] });
    groups.at(-1)!.hits.push(h);
  }

  return (
    <>
      <AppHeader>
        <Link to="/" className="icon-btn back-link" aria-label={t('All projects')}><ArrowLeft size={18} /></Link>
        <h1 className="project-title">{t('Search')}</h1>
      </AppHeader>
      <main className="page page--narrow page--search">
        <form className="search-form" onSubmit={submit} role="search">
          <label className="search grow">
            <Search size={16} aria-hidden="true" />
            <span className="visually-hidden">{t('Search all your projects')}</span>
            <input type="search" autoFocus value={text} onChange={(e) => setText(e.target.value)} placeholder={t('Words, or #tags, in all your projects')} />
          </label>
          <button type="submit" className="btn btn--primary">{t('Search')}</button>
        </form>
        {!q ? (
          <p className="muted">{t('Finds capsules in every project you are a member of: by words in their title, text or notes, or by #tag.')}</p>
        ) : search.isLoading ? (
          <div className="center"><Spinner label={t('Searching')} /></div>
        ) : search.error ? (
          <p className="form-error">{errorText(search.error)}</p>
        ) : !groups.length ? (
          <p className="muted">{t('Nothing found for “{q}”.', { q })}</p>
        ) : (
          <>
            <p className="muted">
              {search.data?.more ? t('The first {n} capsules found. Add words to narrow it down.', { n: search.data.hits.length })
                : tn(search.data?.hits.length ?? 0, '{n} capsule found.', '{n} capsules found.')}
            </p>
            {groups.map((g) => (
              <section key={g.id} className="search-group" aria-label={g.title}>
                <h2 className="section-title"><Link to={`/p/${g.id}`}>{g.title}</Link> <span className="chip__n">{g.hits.length}</span></h2>
                <ul className="view__rows">
                  {g.hits.map((h) => (
                    <li key={h.capsule.id}>
                      <Link className="view__row search-hit" to={`/p/${g.id}?capsule=${encodeURIComponent(h.capsule.id)}`}>
                        <KindBadge kind={h.capsule.type as never} />
                        <span className="search-hit__what">
                          <span className="view__title">{h.capsule.title}</span>
                          <span className="muted">{[t(KIND_LABEL[h.capsule.type] ?? ''), h.capsule.topic, capsuleDate(h.capsule.date ?? undefined)].filter(Boolean).join(' · ')}</span>
                          {h.snippet && <span className="search-hit__snippet">{h.snippet}</span>}
                        </span>
                        {h.capsule.tags.length > 0 && <span className="view__tags">{h.capsule.tags.map((tag) => <span key={tag} className="tag">#{tag}</span>)}</span>}
                        <StatusSwatch status={h.capsule.status as never} />
                      </Link>
                    </li>
                  ))}
                </ul>
              </section>
            ))}
          </>
        )}
      </main>
    </>
  );
}
