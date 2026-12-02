// The source library: every source of your account, grouped by kind, with search and filters
// (year, project, tag, "to check"). Sources are added by hand, by import, or by bringing
// files and links to a board. A switch shows your friends' sources too, or one friend's
// (lot 5): read-only citations you can add to your own library.

import { useMemo, useState } from 'react';
import { useSearchParams } from 'react-router';
import { Download, FileText, MoreHorizontal, Plus, Search, Upload, Users } from 'lucide-react';
import {
  SOURCE_KINDS, duplicateIndex, findDuplicate, sourceHaystack, sourceTitle, type FriendSource, type LibrarySource, type SourceKindId,
} from '@paperclip/core/sources';
import { AppHeader } from '../components/AppHeader.tsx';
import { Button, Menu, MenuItem, Spinner, useToast } from '../components/ui.tsx';
import { errorText, NetworkError } from '../server/client.ts';
import { copyFriendSource, useFriendSources, useFriends } from '../server/friends.ts';
import { exportLibraryUrl, useLibrary } from '../server/library.ts';
import { t, tn } from '../lib/i18n.ts';
import { AddSourceDialog } from '../library/AddSourceDialog.tsx';
import { ImportDialog } from '../library/ImportDialog.tsx';
import { SourceKindTag, SourceLine } from '../library/SourceBits.tsx';
import { SourcePanel } from '../library/SourcePanel.tsx';

type Filters = { kind: SourceKindId | null; q: string; year: string; project: string; tag: string; toCheck: boolean };
const NO_FILTERS: Filters = { kind: null, q: '', year: '', project: '', tag: '', toCheck: false };
/** A row: one of your sources, or a friend's (lot 5). */
type Item = { mine: LibrarySource; theirs?: undefined } | { mine?: undefined; theirs: FriendSource };
const sourceOf = (it: Item) => it.mine ?? it.theirs;

export function LibraryPage() {
  const library = useLibrary();
  const toast = useToast();
  const [params, setParams] = useSearchParams();
  const [f, setF] = useState<Filters>(NO_FILTERS);
  const [selected, setSelected] = useState<Set<string>>(new Set());
  const [dialog, setDialog] = useState<null | 'add' | 'import'>(null);
  const sources = library.data ?? null;
  const openId = params.get('source');
  const open = sources?.find((s) => s.id === openId) ?? null;
  // Whose sources (lot 5): yours, yours and your friends', or one friend's, kept in the address.
  const friendList = useFriends().data?.friends ?? [];
  const whose = friendList.length ? params.get('friend') ?? 'mine' : 'mine';
  const friendSources = useFriendSources(whose !== 'mine');
  const setParam = (key: 'source' | 'friend', value: string | null, replace = false) => setParams((p) => {
    const n = new URLSearchParams(p);
    if (value) n.set(key, value); else n.delete(key);
    return n;
  }, { replace });
  const setOpen = (id: string | null) => setParam('source', id, Boolean(openId && id));
  const items: Item[] | null = sources === null ? null : [
    ...(whose === 'mine' || whose === 'all' ? sources.map((s) => ({ mine: s })) : []),
    ...(whose === 'mine' ? [] : (friendSources.data ?? []).filter((s) => whose === 'all' || s.owner.id === whose).map((s) => ({ theirs: s }))),
  ];
  const mineIndex = useMemo(() => duplicateIndex(sources ?? []), [sources]);

  async function copy(s: FriendSource) {
    try {
      const r = await copyFriendSource(s.id);
      toast(r.reused ? t('You had this source already.') : t('Added to your library, from {name}’s.', { name: s.owner.name }));
      setOpen(r.source.id);
    } catch (e) {
      toast(errorText(e));
    }
  }

  const error = !library.error ? '' : library.error instanceof NetworkError
    ? t('Offline: showing the library saved on this device. Changes need a connection.') : errorText(library.error);

  // What the filters can offer, from the whole library.
  const facets = useMemo(() => {
    const years = new Set<number>();
    const projects = new Map<string, string>();
    const tags = new Set<string>();
    for (const it of items ?? []) {
      const s = sourceOf(it);
      if (s.year != null) years.add(s.year);
      for (const p of it.mine?.projects ?? []) projects.set(p.id, p.title);
      for (const t of s.tags) tags.add(t);
    }
    return {
      years: [...years].sort((a, b) => b - a),
      projects: [...projects].sort((a, b) => a[1].localeCompare(b[1])),
      tags: [...tags].sort((a, b) => a.localeCompare(b)),
    };
  }, [items]); // eslint-disable-line react-hooks/exhaustive-deps

  // Every filter but the kind; the kind list counts what the other filters leave.
  const filtered = useMemo(() => {
    const words = f.q.toLowerCase().split(/\s+/).filter(Boolean);
    return (items ?? []).filter((it) => {
      const s = sourceOf(it);
      if (f.year && String(s.year) !== f.year) return false;
      if (f.project && !it.mine?.projects.some((p) => p.id === f.project)) return false;
      if (f.tag && !s.tags.includes(f.tag)) return false;
      if (f.toCheck && !it.mine?.check) return false;
      if (words.length) {
        const hay = sourceHaystack(s);
        if (!words.every((w) => hay.includes(w))) return false;
      }
      return true;
    });
  }, [items, f.q, f.year, f.project, f.tag, f.toCheck]); // eslint-disable-line react-hooks/exhaustive-deps

  const counts = useMemo(() => {
    const m = new Map<SourceKindId, number>();
    for (const it of filtered) m.set(sourceOf(it).kind, (m.get(sourceOf(it).kind) ?? 0) + 1);
    return m;
  }, [filtered]);
  const shown = f.kind ? filtered.filter((it) => sourceOf(it).kind === f.kind) : filtered;
  const groups = SOURCE_KINDS.map((k) => ({ kind: k, items: shown.filter((it) => sourceOf(it).kind === k.id) })).filter((g) => g.items.length);
  const toCheck = (sources ?? []).filter((s) => s.check).length;
  const filtering = f.q || f.year || f.project || f.tag || f.toCheck || f.kind;

  const toggle = (id: string) => setSelected((sel) => {
    const next = new Set(sel);
    if (next.has(id)) next.delete(id); else next.add(id);
    return next;
  });
  const chosen = [...selected].filter((id) => sources?.some((s) => s.id === id));

  return (
    <>
      <AppHeader />
      <main className="page page--library">
        <div className="page__head">
          <h1>{t('Library')}{items ? <span className="page__count">{items.length}</span> : null}</h1>
          <div className="row">
            <Button onClick={() => setDialog('import')}><Upload size={16} /> {t('Import')}</Button>
            <Menu label={t('Export')} icon={<Download size={18} />}>
              {(close) => (
                <>
                  <MenuItem onClick={() => { close(); location.href = exportLibraryUrl(); }}>{t('Export the whole library')}</MenuItem>
                  <MenuItem disabled={!chosen.length} onClick={() => { close(); location.href = exportLibraryUrl(chosen); }}>
                    {chosen.length ? tn(chosen.length, 'Export {n} selected source', 'Export {n} selected sources') : t('Tick sources to export a selection')}
                  </MenuItem>
                </>
              )}
            </Menu>
            <Button variant="primary" onClick={() => setDialog('add')}><Plus size={16} /> {t('Add source')}</Button>
          </div>
        </div>
        {error && <p className="callout callout--warning">{error}</p>}

        {sources === null ? (
          <div className="center">{library.isError ? <p className="muted">{t('The library could not be loaded.')}</p> : <Spinner />}</div>
        ) : sources.length === 0 && whose === 'mine' ? (
          <div className="empty">
            <h2>{t('Your sources, in one place')}</h2>
            <p>
              {t('Every article, book, page or document you draw on. Capsules in any project can cite them, with a page or a timestamp. Drop files or links on a board, add a source here, or import the references from a past AI conversation.')}
            </p>
            <div className="row">
              <Button variant="primary" onClick={() => setDialog('add')}><Plus size={16} /> {t('Add a source')}</Button>
              <Button onClick={() => setDialog('import')}><Upload size={16} /> {t('Import from a conversation')}</Button>
              {friendList.length > 0 && <Button onClick={() => setParam('friend', 'all')}><Users size={16} /> {t('Your friends’ sources')}</Button>}
            </div>
          </div>
        ) : (
          <div className="library">
            <nav className="library__kinds" aria-label={t('Kinds')}>
              <button type="button" className="library__kind" aria-pressed={!f.kind} onClick={() => setF((x) => ({ ...x, kind: null }))}>
                {t('All')} <span className="chip__n">{filtered.length}</span>
              </button>
              {SOURCE_KINDS.filter((k) => counts.get(k.id) || f.kind === k.id).map((k) => (
                <button key={k.id} type="button" className="library__kind" aria-pressed={f.kind === k.id}
                  onClick={() => setF((x) => ({ ...x, kind: x.kind === k.id ? null : k.id }))}>
                  {t(k.label)} <span className="chip__n">{counts.get(k.id) ?? 0}</span>
                </button>
              ))}
            </nav>

            <div className="library__main">
              <div className="library__filters">
                {friendList.length > 0 && (
                  <label className="library__whose">
                    <Users size={16} aria-hidden="true" />
                    <select className="input library__select" aria-label={t('Whose sources')} value={whose} onChange={(e) => setParam('friend', e.target.value === 'mine' ? null : e.target.value, true)}>
                      <option value="mine">{t('Your sources')}</option>
                      <option value="all">{t('Yours and your friends’')}</option>
                      {friendList.map((fr) => <option key={fr.id} value={fr.id}>{t('{name}’s', { name: fr.name || fr.email })}</option>)}
                    </select>
                  </label>
                )}
                <label className="search grow">
                  <Search size={16} aria-hidden="true" />
                  <span className="visually-hidden">{t('Search sources')}</span>
                  <input type="search" placeholder={t('Search titles, authors, tags, notes')} value={f.q} onChange={(e) => setF((x) => ({ ...x, q: e.target.value }))} />
                </label>
                {facets.years.length > 0 && (
                  <select className="input library__select" aria-label={t('Year')} value={f.year} onChange={(e) => setF((x) => ({ ...x, year: e.target.value }))}>
                    <option value="">{t('Any year')}</option>
                    {facets.years.map((y) => <option key={y} value={y}>{y}</option>)}
                  </select>
                )}
                {facets.projects.length > 0 && (
                  <select className="input library__select" aria-label={t('Cited in')} value={f.project} onChange={(e) => setF((x) => ({ ...x, project: e.target.value }))}>
                    <option value="">{t('Any project')}</option>
                    {facets.projects.map(([id, title]) => <option key={id} value={id}>{title}</option>)}
                  </select>
                )}
                {facets.tags.length > 0 && (
                  <select className="input library__select" aria-label={t('Tag')} value={f.tag} onChange={(e) => setF((x) => ({ ...x, tag: e.target.value }))}>
                    <option value="">{t('Any tag')}</option>
                    {facets.tags.map((t) => <option key={t} value={t}>{t}</option>)}
                  </select>
                )}
                {toCheck > 0 && (
                  <button type="button" className="chip" aria-pressed={f.toCheck} onClick={() => setF((x) => ({ ...x, toCheck: !x.toCheck }))}>
                    <span className="mark mark--check">!</span> {t('To check')} <span className="chip__n">{toCheck}</span>
                  </button>
                )}
                {filtering && <Button size="sm" variant="ghost" onClick={() => setF(NO_FILTERS)}>{t('Clear')}</Button>}
              </div>

              {chosen.length > 0 && (
                <div className="library__selection">
                  <span>{tn(chosen.length, '{n} source selected', '{n} sources selected')}</span>
                  <Button size="sm" onClick={() => { location.href = exportLibraryUrl(chosen); }}><Download size={14} /> {t('Export')}</Button>
                  <Button size="sm" variant="ghost" onClick={() => setSelected(new Set())}>{t('Clear')}</Button>
                </div>
              )}

              {whose !== 'mine' && friendSources.isLoading ? <div className="center"><Spinner label={t('Loading your friends’ sources')} /></div> : null}
              {whose !== 'mine' && friendSources.error ? <p className="form-error">{errorText(friendSources.error)}</p> : null}
              {groups.length === 0 ? (
                <p className="muted library__none">{whose !== 'mine' && whose !== 'all' && !friendSources.isLoading ? t('This friend shares no source with friends yet.') : t('No source matches.')}</p>
              ) : groups.map((g) => (
                <section key={g.kind.id} className="library__group" aria-label={t(g.kind.label)}>
                  {!f.kind && <h2 className="section-title">{t(g.kind.label)} <span className="chip__n">{g.items.length}</span></h2>}
                  <ul className="source-list">
                    {g.items.map((it) => it.mine ? (
                      <SourceRow key={it.mine.id} s={it.mine} open={it.mine.id === openId} selected={selected.has(it.mine.id)}
                        onToggle={() => toggle(it.mine.id)} onOpen={() => setOpen(it.mine.id)} />
                    ) : (
                      <FriendSourceRow key={`f-${it.theirs.id}`} s={it.theirs} have={findDuplicate(it.theirs, mineIndex)}
                        onCopy={() => void copy(it.theirs)} onOpenMine={(id) => setOpen(id)} />
                    ))}
                  </ul>
                </section>
              ))}
            </div>
          </div>
        )}
      </main>

      {open && <SourcePanel source={open} onClose={() => setOpen(null)} />}
      <AddSourceDialog open={dialog === 'add'} onClose={() => setDialog(null)} library={sources ?? []}
        onAdded={(s) => setOpen(s.id)} onOpenExisting={(id) => setOpen(id)} />
      <ImportDialog open={dialog === 'import'} onClose={() => setDialog(null)} defaultTarget={{ kind: 'library' }} />
    </>
  );
}

function SourceRow({ s, open, selected, onToggle, onOpen }: { s: LibrarySource; open: boolean; selected: boolean; onToggle: () => void; onOpen: () => void }) {
  return (
    <li className={`source-row${open ? ' is-open' : ''}`}>
      <input type="checkbox" className="source-row__check" checked={selected} onChange={onToggle} aria-label={t('Select {title}', { title: sourceTitle(s) })} />
      <button type="button" className="source-row__body" onClick={onOpen}>
        <SourceLine s={s} />
        <span className="source-row__tags">
          {s.kindUnsure && <SourceKindTag kind={s.kind} unsure />}
          {s.file && <span className="pill"><FileText size={12} /> {t('Document')}</span>}
          {s.check && <span className="pill pill--check">{t('To check')}</span>}
          {s.copiedFrom && <span className="pill" title={t('Copied from a friend’s library')}>{t('From {name}’s library', { name: s.copiedFrom })}</span>}
          {s.projects.length > 0 && <span className="pill">{tn(s.projects.length, '{n} project', '{n} projects')}</span>}
          {s.tags.slice(0, 3).map((t) => <span key={t} className="pill">{t}</span>)}
        </span>
      </button>
      <div className="source-row__menu">
        <Menu label={t('Options for {title}', { title: sourceTitle(s) })} icon={<MoreHorizontal size={16} />}>
          {(close) => (
            <>
              <MenuItem onClick={() => { close(); onOpen(); }}>{t('Open')}</MenuItem>
              <MenuItem onClick={() => { close(); location.href = exportLibraryUrl([s.id]); }}><Download size={15} /> {t('Export as JSON')}</MenuItem>
            </>
          )}
        </Menu>
      </div>
    </li>
  );
}

/** A friend's source (lot 5): its citation, whose it is, and adding it to your library. */
function FriendSourceRow({ s, have, onCopy, onOpenMine }: { s: FriendSource; have: LibrarySource | null; onCopy: () => void; onOpenMine: (id: string) => void }) {
  return (
    <li className="source-row source-row--friend">
      <span className="source-row__check" aria-hidden="true" />
      <div className="source-row__body">
        <SourceLine s={s} link />
        <span className="source-row__tags">
          <span className="pill pill--friend"><Users size={12} /> {t('{name}’s', { name: s.owner.name })}</span>
          {s.tags.slice(0, 3).map((t) => <span key={t} className="pill">{t}</span>)}
        </span>
      </div>
      <div className="source-row__menu">
        {have ? <Button size="sm" variant="ghost" onClick={() => onOpenMine(have.id)}>{t('In your library')}</Button>
          : <Button size="sm" onClick={onCopy}><Plus size={14} /> <span className="hide-sm">{t('Add to my library')}</span></Button>}
      </div>
    </li>
  );
}
