// Choosing the source a capsule cites, and where in it. The choices are your library and the
// sources the project already cites (a capsule may cite those, even if someone else owns
// them). A new source can be added on the spot.

import { useMemo, useState } from 'react';
import { createPortal } from 'react-dom';
import { Plus, Search, X } from 'lucide-react';
import { sourceHaystack, type LibrarySource } from '@paperclip/core/sources';
import { Button } from '../components/ui.tsx';
import type { AnySource } from '../server/library.ts';
import { t } from '../lib/i18n.ts';
import { AddSourceDialog } from './AddSourceDialog.tsx';
import { SourceKindTag, SourceLine } from './SourceBits.tsx';

type Props = {
  sourceId: string;
  locator: string;
  /** Sources this capsule may cite, by id. */
  choices: Map<string, AnySource>;
  library: LibrarySource[];
  /** False for someone not signed in, who has no library. */
  canAdd: boolean;
  onChange: (sourceId: string, locator: string) => void;
};

const SHOWN = 40;

export function SourcePicker({ sourceId, locator, choices, library, canAdd, onChange }: Props) {
  const [picking, setPicking] = useState(false);
  const [q, setQ] = useState('');
  const [adding, setAdding] = useState(false);
  const current = sourceId ? choices.get(sourceId) ?? null : null;

  const matches = useMemo(() => {
    const words = q.toLowerCase().split(/\s+/).filter(Boolean);
    return [...choices.values()].filter((s) => !words.length || words.every((w) => sourceHaystack({ ...s, note: '' }).includes(w)));
  }, [choices, q]);

  const choose = (id: string) => { onChange(id, locator); setPicking(false); setQ(''); };

  return (
    <div className="field source-picker">
      <span className="field__label" id="sp-label">{t('Source from a library')}</span>
      {sourceId && !picking ? (
        <div className="source-picker__current">
          {current ? <SourceLine s={current} /> : <span className="muted">{t('A source that was deleted, or that you cannot see.')}</span>}
          <div className="row">
            <Button size="sm" onClick={() => setPicking(true)}>{t('Change')}</Button>
            <Button size="sm" variant="ghost" onClick={() => onChange('', '')}><X size={14} /> {t('Remove')}</Button>
          </div>
        </div>
      ) : picking ? (
        <div className="source-picker__box">
          <label className="search">
            <Search size={16} aria-hidden="true" />
            <span className="visually-hidden">{t('Search sources')}</span>
            <input type="search" autoFocus placeholder={t('Search your sources')} value={q} onChange={(e) => setQ(e.target.value)}
              onKeyDown={(e) => { if (e.key === 'Enter') { e.preventDefault(); if (matches[0]) choose(matches[0].id); } }} />
          </label>
          <ul className="source-picker__list" aria-labelledby="sp-label">
            {matches.slice(0, SHOWN).map((s) => (
              <li key={s.id}>
                <button type="button" className={s.id === sourceId ? 'is-current' : ''} onClick={() => choose(s.id)}>
                  <SourceLine s={s} />
                  <SourceKindTag kind={s.kind} />
                </button>
              </li>
            ))}
            {!matches.length && <li className="muted source-picker__empty">{choices.size ? t('No source matches.') : t('Your library is empty.')}</li>}
            {matches.length > SHOWN && <li className="muted source-picker__empty">{t('{n} more: search to narrow.', { n: matches.length - SHOWN })}</li>}
          </ul>
          <div className="row">
            {canAdd && <Button size="sm" onClick={() => setAdding(true)}><Plus size={14} /> {t('Add a new source')}</Button>}
            <Button size="sm" variant="ghost" onClick={() => { setPicking(false); setQ(''); }}>{t('Cancel')}</Button>
          </div>
        </div>
      ) : (
        <div><Button size="sm" onClick={() => setPicking(true)}>{t('Choose a source')}</Button></div>
      )}
      {sourceId && (
        <input className="input" aria-label={t('Where in the source')} value={locator} maxLength={200}
          placeholder={t('Where in it: p. 12, chapter 3, 12:40')} onChange={(e) => onChange(sourceId, e.target.value)} />
      )}
      {/* Outside the capsule's form: forms cannot nest. */}
      {createPortal(
        <AddSourceDialog open={adding} onClose={() => setAdding(false)} library={library}
          initial={/^https?:\/\//i.test(q.trim()) ? { url: q.trim() } : q.trim() ? { title: q.trim() } : undefined}
          onAdded={(s) => choose(s.id)} onOpenExisting={choose} existingLabel={t('Cite it')} />,
        document.body,
      )}
    </div>
  );
}
