// The source library: every source of your account in a table, with search and filters
// (kind, year, project, tag, "to check"), and the open source in a panel beside it. Sources are added by hand, by import, or by bringing
// files and links to a board. A switch shows your friends' sources too, or one friend's
// (lot 5): read-only citations you can add to your own library.

import { useMemo, useState, type ReactNode } from 'react';
import { useSearchParams } from 'react-router';
import { ChevronDown, Download, FileText, Plus, Search, Upload, Users } from 'lucide-react';
import {
  SOURCE_KINDS, SOURCE_KIND_LABEL, duplicateIndex, findDuplicate, sourceHaystack, sourceTitle, type FriendSource, type LibrarySource, type SourceKindId,
} from '@paperclip/core/sources';
import { AppHeader } from '../components/AppHeader.tsx';
import { Avatar, Button, Menu, MenuItem, Spinner, useToast, Mark } from '../components/ui.tsx';
import { errorText, NetworkError } from '../server/client.ts';
import { copyFriendSource, useFriendSources, useFriends } from '../server/friends.ts';
import { exportLibraryUrl, useLibrary } from '../server/library.ts';
import { t, tn } from '../lib/i18n.ts';
import { AddSourceDialog } from '../library/AddSourceDialog.tsx';
import { ImportDialog } from '../library/ImportDialog.tsx';
import { SourceKindTag, SourceLine } from '../library/SourceBits.tsx';
import { SourcePanel } from '../library/SourcePanel.tsx';
import { TextHits } from '../library/SourceText.tsx';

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
  const toCheck = (sources ?? []).filter((s) => s.check).length;
  const filtering = f.q || f.year || f.project || f.tag || f.toCheck || f.kind;

  const toggle = (id: string) => setSelected((sel) => {
    const next = new Set(sel);
    if (next.has(id)) next.delete(id); else next.add(id);
    return next;
  });
  const chosen = [...selected].filter((id) => sources?.some((s) => s.id === id));

  const theirs = (items ?? []).filter((it) => it.theirs).length;
  const countLine = items === null ? '' : theirs
    ? `${tn(items.length - theirs, '{n} source', '{n} sources')} · ${tn(theirs, '{n} from a friend', '{n} from friends')}`
    : tn(items.length, '{n} source', '{n} sources');

  return (
    <div className="shell">
      <AppHeader />
      <div className="shell__body">
      <main className="lib">
        <div className="lib__head">
          <h1 className="lib__title">{t('Library')}</h1>
          {items && <p className="lib__count">{countLine}</p>}
          <span className="grow" />
          <div className="row">
            <Button variant="ghost" onClick={() => setDialog('import')}><Upload size={16} /> <span className="visually-hidden-sm">{t('Import')}</span></Button>
            <Menu label={t('Export')} icon={<Download size={16} />} text={t('Export')} variant="ghost">
              {(close) => (
                <>
                  <MenuItem onClick={() => { close(); location.href = exportLibraryUrl(); }}>{t('Export the whole library')}</MenuItem>
                  <MenuItem disabled={!chosen.length} onClick={() => { close(); location.href = exportLibraryUrl(chosen); }}>
                    {chosen.length ? tn(chosen.length, 'Export {n} selected source', 'Export {n} selected sources') : t('Tick sources to export a selection')}
                  </MenuItem>
                </>
              )}
            </Menu>
            <Button variant="primary" onClick={() => setDialog('add')}><Plus size={16} /> {t('Add a source')}</Button>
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
          <>
            <div className="lib__filters">
              <label className="search">
                <Search size={16} aria-hidden="true" />
                <span className="visually-hidden">{t('Search sources')}</span>
                <input type="search" placeholder={t('Search titles, authors, tags, notes')} value={f.q} onChange={(e) => setF((x) => ({ ...x, q: e.target.value }))} />
              </label>
              {friendList.length > 0 && (
                <Pick on={whose !== 'mine'} icon={<Users size={14} aria-hidden="true" />} label={t('Whose sources')} value={whose}
                  onChange={(v) => setParam('friend', v === 'mine' ? null : v, true)}>
                  <option value="mine">{t('Your sources')}</option>
                  <option value="all">{t('Yours and your friends’')}</option>
                  {friendList.map((fr) => <option key={fr.id} value={fr.id}>{t('{name}’s', { name: fr.name || fr.email })}</option>)}
                </Pick>
              )}
              <Pick on={Boolean(f.kind)} label={t('Kind')} value={f.kind ?? ''} onChange={(v) => setF((x) => ({ ...x, kind: (v || null) as SourceKindId | null }))}>
                <option value="">{t('Any kind')}</option>
                {SOURCE_KINDS.filter((k) => counts.get(k.id) || f.kind === k.id).map((k) => (
                  <option key={k.id} value={k.id}>{t(k.label)} ({counts.get(k.id) ?? 0})</option>
                ))}
              </Pick>
              {facets.years.length > 0 && (
                <Pick on={Boolean(f.year)} label={t('Year')} value={f.year} onChange={(v) => setF((x) => ({ ...x, year: v }))}>
                  <option value="">{t('Any year')}</option>
                  {facets.years.map((y) => <option key={y} value={y}>{y}</option>)}
                </Pick>
              )}
              {facets.projects.length > 0 && (
                <Pick on={Boolean(f.project)} label={t('Cited in')} value={f.project} onChange={(v) => setF((x) => ({ ...x, project: v }))}>
                  <option value="">{t('Any project')}</option>
                  {facets.projects.map(([id, title]) => <option key={id} value={id}>{title}</option>)}
                </Pick>
              )}
              {facets.tags.length > 0 && (
                <Pick on={Boolean(f.tag)} label={t('Tag')} value={f.tag} onChange={(v) => setF((x) => ({ ...x, tag: v }))}>
                  <option value="">{t('Any tag')}</option>
                  {facets.tags.map((t) => <option key={t} value={t}>{t}</option>)}
                </Pick>
              )}
              {toCheck > 0 && (
                <button type="button" className="chip" aria-pressed={f.toCheck} onClick={() => setF((x) => ({ ...x, toCheck: !x.toCheck }))}>
                  <Mark kind="check" bare /> {t('To check')} <span className="chip__n">{toCheck}</span>
                </button>
              )}
              {filtering && <Button size="sm" variant="ghost" onClick={() => setF(NO_FILTERS)}>{t('Clear')}</Button>}
            </div>

            {chosen.length > 0 && (
              <div className="lib__selection" role="status">
                <span>{tn(chosen.length, '{n} source selected', '{n} sources selected')}</span>
                <Button size="sm" onClick={() => { location.href = exportLibraryUrl(chosen); }}><Download size={14} /> {t('Export')}</Button>
                <Button size="sm" variant="ghost" onClick={() => setSelected(new Set())}>{t('Clear')}</Button>
              </div>
            )}

            {whose !== 'mine' && friendSources.isLoading ? <div className="center"><Spinner label={t('Loading your friends’ sources')} /></div> : null}
            {whose !== 'mine' && friendSources.error ? <p className="form-error">{errorText(friendSources.error)}</p> : null}
            {shown.length === 0 ? (
              <p className="muted lib__none">{whose !== 'mine' && whose !== 'all' && !friendSources.isLoading ? t('This friend shares no source with friends yet.') : t('No source matches.')}</p>
            ) : (
              <div className="tablebox">
                <table className="lib-table">
                  <thead>
                    <tr>
                      <th className="lib-table__check"><span className="visually-hidden">{t('Selected')}</span></th>
                      <th>{t('Source')}</th>
                      <th className="hide-sm">{t('Kind')}</th>
                      <th className="num hide-sm">{t('Projects')}</th>
                      {whose !== 'mine' && <th className="hide-sm">{t('Whose')}</th>}
                      <th className="lib-table__marks"><span className="visually-hidden">{t('Marks')}</span></th>
                    </tr>
                  </thead>
                  <tbody>
                    {shown.map((it) => it.mine ? (
                      <SourceRow key={it.mine.id} s={it.mine} open={it.mine.id === openId} selected={selected.has(it.mine.id)} whose={whose !== 'mine'}
                        onToggle={() => toggle(it.mine.id)} onOpen={() => setOpen(it.mine.id)} />
                    ) : (
                      <FriendSourceRow key={`f-${it.theirs.id}`} s={it.theirs} have={findDuplicate(it.theirs, mineIndex)}
                        onCopy={() => void copy(it.theirs)} onOpenMine={(id) => setOpen(id)} />
                    ))}
                  </tbody>
                </table>
              </div>
            )}
            {/* Lot 33: the words searched, inside your documents too. */}
            {whose === 'mine' && <TextHits q={f.q} titleOf={(id) => { const x = sources.find((s) => s.id === id); return x ? sourceTitle(x) : null; }} onOpen={(id) => setOpen(id)} />}
          </>
        )}
      </main>
      {open && <SourcePanel source={open} onClose={() => setOpen(null)} />}
      </div>

      <AddSourceDialog open={dialog === 'add'} onClose={() => setDialog(null)} library={sources ?? []}
        onAdded={(s) => setOpen(s.id)} onOpenExisting={(id) => setOpen(id)} />
      <ImportDialog open={dialog === 'import'} onClose={() => setDialog(null)} defaultTarget={{ kind: 'library' }} />
    </div>
  );
}

/** A filter as a chip: a quiet select that shows when it narrows the list. */
function Pick({ on, icon, label, value, onChange, children }: {
  on: boolean; icon?: ReactNode; label: string; value: string; onChange: (v: string) => void; children: ReactNode;
}) {
  return (
    <span className={`pick pick--chip${on ? ' is-on' : ''}`}>
      {icon}
      <select aria-label={label} title={label} value={value} onChange={(e) => onChange(e.target.value)}>{children}</select>
      <ChevronDown size={14} aria-hidden="true" />
    </span>
  );
}

function SourceRow({ s, open, selected, whose, onToggle, onOpen }: {
  s: LibrarySource; open: boolean; selected: boolean; whose: boolean; onToggle: () => void; onOpen: () => void;
}) {
  return (
    <tr aria-selected={open} onClick={onOpen}>
      <td className="lib-table__check" onClick={(e) => e.stopPropagation()}>
        <input type="checkbox" checked={selected} onChange={onToggle} aria-label={t('Select {title}', { title: sourceTitle(s) })} />
      </td>
      <td>
        <button type="button" className="lib-table__open" onClick={(e) => { e.stopPropagation(); onOpen(); }}><SourceLine s={s} /></button>
        {(s.copiedFrom || s.tags.length > 0) && (
          <span className="lib-table__tags">
            {s.copiedFrom && <span className="tag" title={t('Copied from a friend’s library')}>{t('From {name}’s library', { name: s.copiedFrom })}</span>}
            {s.tags.slice(0, 3).map((t) => <span key={t} className="tag">#{t}</span>)}
          </span>
        )}
      </td>
      <td className="hide-sm">{s.kindUnsure ? <SourceKindTag kind={s.kind} unsure /> : t(SOURCE_KIND_LABEL[s.kind] ?? 'Other')}</td>
      <td className="num hide-sm">{s.projects.length}</td>
      {whose && <td className="hide-sm"><span className="owner">{t('You')}</span></td>}
      <td className="lib-table__marks">
        {s.file && <span className="lib-table__mark" role="img" aria-label={t('Document')} title={t('Document')}><FileText size={14} /></span>}
        {s.visibility === 'private' && <Mark kind="hidden" bare title={t('Hidden from friends.')} />}
        {s.check && <Mark kind="check" bare title={t('To check: {check}', { check: s.check })} />}
      </td>
    </tr>
  );
}

/** A friend's source (lot 5): its citation, whose it is, and adding it to your library. */
function FriendSourceRow({ s, have, onCopy, onOpenMine }: { s: FriendSource; have: LibrarySource | null; onCopy: () => void; onOpenMine: (id: string) => void }) {
  return (
    <tr className="lib-table__friend">
      <td className="lib-table__check" />
      <td>
        <SourceLine s={s} link />
        {s.tags.length > 0 && <span className="lib-table__tags">{s.tags.slice(0, 3).map((t) => <span key={t} className="tag">#{t}</span>)}</span>}
      </td>
      <td className="hide-sm">{t(SOURCE_KIND_LABEL[s.kind] ?? 'Other')}</td>
      <td className="num hide-sm">–</td>
      <td className="hide-sm"><span className="owner"><Avatar name={s.owner.name} size={20} /> {s.owner.name}</span></td>
      <td className="lib-table__marks">
        {have ? <Button size="sm" variant="ghost" onClick={() => onOpenMine(have.id)}>{t('In your library')}</Button>
          : <Button size="sm" onClick={onCopy}><Plus size={14} /> <span className="visually-hidden-sm">{t('Add to my library')}</span></Button>}
      </td>
    </tr>
  );
}
