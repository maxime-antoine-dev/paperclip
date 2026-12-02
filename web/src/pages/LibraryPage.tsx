// The source library: every source of your account, grouped by kind, with search and filters
// (year, project, tag, "to check"). Sources are added by hand, by import, or by bringing
// files and links to a board.

import { useMemo, useState } from 'react';
import { useSearchParams } from 'react-router';
import { Download, FileText, MoreHorizontal, Plus, Search, Upload } from 'lucide-react';
import {
  SOURCE_KINDS, sourceHaystack, sourceTitle, type LibrarySource, type SourceKindId,
} from '@paperclip/core/sources';
import { AppHeader } from '../components/AppHeader.tsx';
import { Button, Menu, MenuItem, Spinner } from '../components/ui.tsx';
import { errorText, NetworkError } from '../server/client.ts';
import { exportLibraryUrl, useLibrary } from '../server/library.ts';
import { plural } from '../lib/format.ts';
import { AddSourceDialog } from '../library/AddSourceDialog.tsx';
import { ImportDialog } from '../library/ImportDialog.tsx';
import { SourceKindTag, SourceLine } from '../library/SourceBits.tsx';
import { SourcePanel } from '../library/SourcePanel.tsx';

type Filters = { kind: SourceKindId | null; q: string; year: string; project: string; tag: string; toCheck: boolean };
const NO_FILTERS: Filters = { kind: null, q: '', year: '', project: '', tag: '', toCheck: false };

export function LibraryPage() {
  const library = useLibrary();
  const [params, setParams] = useSearchParams();
  const [f, setF] = useState<Filters>(NO_FILTERS);
  const [selected, setSelected] = useState<Set<string>>(new Set());
  const [dialog, setDialog] = useState<null | 'add' | 'import'>(null);
  const sources = library.data ?? null;
  const openId = params.get('source');
  const open = sources?.find((s) => s.id === openId) ?? null;
  const setOpen = (id: string | null) => setParams(id ? { source: id } : {}, { replace: Boolean(openId && id) });

  const error = !library.error ? '' : library.error instanceof NetworkError
    ? 'Offline: showing the library saved on this device. Changes need a connection.' : errorText(library.error);

  // What the filters can offer, from the whole library.
  const facets = useMemo(() => {
    const years = new Set<number>();
    const projects = new Map<string, string>();
    const tags = new Set<string>();
    for (const s of sources ?? []) {
      if (s.year != null) years.add(s.year);
      for (const p of s.projects) projects.set(p.id, p.title);
      for (const t of s.tags) tags.add(t);
    }
    return {
      years: [...years].sort((a, b) => b - a),
      projects: [...projects].sort((a, b) => a[1].localeCompare(b[1])),
      tags: [...tags].sort((a, b) => a.localeCompare(b)),
    };
  }, [sources]);

  // Every filter but the kind; the kind list counts what the other filters leave.
  const filtered = useMemo(() => {
    const words = f.q.toLowerCase().split(/\s+/).filter(Boolean);
    return (sources ?? []).filter((s) => {
      if (f.year && String(s.year) !== f.year) return false;
      if (f.project && !s.projects.some((p) => p.id === f.project)) return false;
      if (f.tag && !s.tags.includes(f.tag)) return false;
      if (f.toCheck && !s.check) return false;
      if (words.length) {
        const hay = sourceHaystack(s);
        if (!words.every((w) => hay.includes(w))) return false;
      }
      return true;
    });
  }, [sources, f.q, f.year, f.project, f.tag, f.toCheck]);

  const counts = useMemo(() => {
    const m = new Map<SourceKindId, number>();
    for (const s of filtered) m.set(s.kind, (m.get(s.kind) ?? 0) + 1);
    return m;
  }, [filtered]);
  const shown = f.kind ? filtered.filter((s) => s.kind === f.kind) : filtered;
  const groups = SOURCE_KINDS.map((k) => ({ kind: k, items: shown.filter((s) => s.kind === k.id) })).filter((g) => g.items.length);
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
          <h1>Library{sources ? <span className="page__count">{sources.length}</span> : null}</h1>
          <div className="row">
            <Button onClick={() => setDialog('import')}><Upload size={16} /> Import</Button>
            <Menu label="Export" icon={<Download size={18} />}>
              {(close) => (
                <>
                  <MenuItem onClick={() => { close(); location.href = exportLibraryUrl(); }}>Export the whole library</MenuItem>
                  <MenuItem disabled={!chosen.length} onClick={() => { close(); location.href = exportLibraryUrl(chosen); }}>
                    {chosen.length ? `Export ${plural(chosen.length, 'selected source')}` : 'Tick sources to export a selection'}
                  </MenuItem>
                </>
              )}
            </Menu>
            <Button variant="primary" onClick={() => setDialog('add')}><Plus size={16} /> Add source</Button>
          </div>
        </div>
        {error && <p className="callout callout--warning">{error}</p>}

        {sources === null ? (
          <div className="center">{library.isError ? <p className="muted">The library could not be loaded.</p> : <Spinner />}</div>
        ) : sources.length === 0 ? (
          <div className="empty">
            <h2>Your sources, in one place</h2>
            <p>
              Every article, book, page or document you draw on. Capsules in any project can cite them, with a page or a
              timestamp. Drop files or links on a board, add a source here, or import the references from a past AI
              conversation.
            </p>
            <div className="row">
              <Button variant="primary" onClick={() => setDialog('add')}><Plus size={16} /> Add a source</Button>
              <Button onClick={() => setDialog('import')}><Upload size={16} /> Import from a conversation</Button>
            </div>
          </div>
        ) : (
          <div className="library">
            <nav className="library__kinds" aria-label="Kinds">
              <button type="button" className="library__kind" aria-pressed={!f.kind} onClick={() => setF((x) => ({ ...x, kind: null }))}>
                All <span className="chip__n">{filtered.length}</span>
              </button>
              {SOURCE_KINDS.filter((k) => counts.get(k.id) || f.kind === k.id).map((k) => (
                <button key={k.id} type="button" className="library__kind" aria-pressed={f.kind === k.id}
                  onClick={() => setF((x) => ({ ...x, kind: x.kind === k.id ? null : k.id }))}>
                  {k.label} <span className="chip__n">{counts.get(k.id) ?? 0}</span>
                </button>
              ))}
            </nav>

            <div className="library__main">
              <div className="library__filters">
                <label className="search grow">
                  <Search size={16} aria-hidden="true" />
                  <span className="visually-hidden">Search sources</span>
                  <input type="search" placeholder="Search titles, authors, tags, notes" value={f.q} onChange={(e) => setF((x) => ({ ...x, q: e.target.value }))} />
                </label>
                {facets.years.length > 0 && (
                  <select className="input library__select" aria-label="Year" value={f.year} onChange={(e) => setF((x) => ({ ...x, year: e.target.value }))}>
                    <option value="">Any year</option>
                    {facets.years.map((y) => <option key={y} value={y}>{y}</option>)}
                  </select>
                )}
                {facets.projects.length > 0 && (
                  <select className="input library__select" aria-label="Cited in" value={f.project} onChange={(e) => setF((x) => ({ ...x, project: e.target.value }))}>
                    <option value="">Any project</option>
                    {facets.projects.map(([id, title]) => <option key={id} value={id}>{title}</option>)}
                  </select>
                )}
                {facets.tags.length > 0 && (
                  <select className="input library__select" aria-label="Tag" value={f.tag} onChange={(e) => setF((x) => ({ ...x, tag: e.target.value }))}>
                    <option value="">Any tag</option>
                    {facets.tags.map((t) => <option key={t} value={t}>{t}</option>)}
                  </select>
                )}
                {toCheck > 0 && (
                  <button type="button" className="chip" aria-pressed={f.toCheck} onClick={() => setF((x) => ({ ...x, toCheck: !x.toCheck }))}>
                    <span className="mark mark--check">!</span> To check <span className="chip__n">{toCheck}</span>
                  </button>
                )}
                {filtering && <Button size="sm" variant="ghost" onClick={() => setF(NO_FILTERS)}>Clear</Button>}
              </div>

              {chosen.length > 0 && (
                <div className="library__selection">
                  <span>{plural(chosen.length, 'source')} selected</span>
                  <Button size="sm" onClick={() => { location.href = exportLibraryUrl(chosen); }}><Download size={14} /> Export</Button>
                  <Button size="sm" variant="ghost" onClick={() => setSelected(new Set())}>Clear</Button>
                </div>
              )}

              {groups.length === 0 ? (
                <p className="muted library__none">No source matches.</p>
              ) : groups.map((g) => (
                <section key={g.kind.id} className="library__group" aria-label={g.kind.label}>
                  {!f.kind && <h2 className="section-title">{g.kind.label} <span className="chip__n">{g.items.length}</span></h2>}
                  <ul className="source-list">
                    {g.items.map((s) => (
                      <SourceRow key={s.id} s={s} open={s.id === openId} selected={selected.has(s.id)}
                        onToggle={() => toggle(s.id)} onOpen={() => setOpen(s.id)} />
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
      <input type="checkbox" className="source-row__check" checked={selected} onChange={onToggle} aria-label={`Select ${sourceTitle(s)}`} />
      <button type="button" className="source-row__body" onClick={onOpen}>
        <SourceLine s={s} />
        <span className="source-row__tags">
          {s.kindUnsure && <SourceKindTag kind={s.kind} unsure />}
          {s.file && <span className="pill"><FileText size={12} /> Document</span>}
          {s.check && <span className="pill pill--check">To check</span>}
          {s.projects.length > 0 && <span className="pill">{plural(s.projects.length, 'project')}</span>}
          {s.tags.slice(0, 3).map((t) => <span key={t} className="pill">{t}</span>)}
        </span>
      </button>
      <div className="source-row__menu">
        <Menu label={`Options for ${sourceTitle(s)}`} icon={<MoreHorizontal size={16} />}>
          {(close) => (
            <>
              <MenuItem onClick={() => { close(); onOpen(); }}>Open</MenuItem>
              <MenuItem onClick={() => { close(); location.href = exportLibraryUrl([s.id]); }}><Download size={15} /> Export as JSON</MenuItem>
            </>
          )}
        </Menu>
      </div>
    </li>
  );
}
