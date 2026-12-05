// The writing settings of a project (lot 4): its preset (how the piece is laid out and
// exported), how sources are cited, the style the AI writes in, and a target length. They
// are part of the board, so they sync and travel in an export. Beside the page since lot 11.

import { useEffect, useState, type FormEvent } from 'react';
import type { Op } from '@paperclip/core/ops';
import { ArrowDown, ArrowUp, Plus, Trash2 } from 'lucide-react';
import { authorsOf, CITATION_STYLES, PIECE_LANGS, PRESETS, WRITING_LIMITS, presetOf, type Author, type CitationStyle, type PieceLang, type PresetId, type Writing } from '@paperclip/core/writing';
import { t } from '../lib/i18n.ts';
import { Button, Field, IconButton, SidePanel } from '../components/ui.tsx';

export function WritingSettingsPanel({ open, onClose, writing, dispatch }: {
  open: boolean; onClose: () => void; writing: Writing; dispatch: (op: Op) => string | null;
}) {
  const [preset, setPreset] = useState<PresetId>(presetOf(writing.preset).id);
  const [citations, setCitations] = useState<CitationStyle>(writing.citations);
  const [style, setStyle] = useState(writing.style);
  const [length, setLength] = useState(writing.length == null ? '' : String(writing.length));
  const [language, setLanguage] = useState<PieceLang>(writing.language);
  // Lot 36: the front matter.
  const [subtitle, setSubtitle] = useState(writing.subtitle ?? '');
  // Lot 37: the authors in order, each with an affiliation; an empty row is dropped on saving.
  const [authors, setAuthors] = useState<Author[]>(authorsOf(writing));
  const [abstract, setAbstract] = useState(writing.abstract ?? '');
  const [error, setError] = useState('');

  useEffect(() => {
    if (!open) return;
    setPreset(presetOf(writing.preset).id);
    setCitations(writing.citations);
    setStyle(writing.style);
    setLength(writing.length == null ? '' : String(writing.length));
    setLanguage(writing.language);
    setSubtitle(writing.subtitle ?? '');
    setAuthors(authorsOf(writing));
    setAbstract(writing.abstract ?? '');
    setError('');
  }, [open]); // eslint-disable-line react-hooks/exhaustive-deps

  function save(e: FormEvent) {
    e.preventDefault();
    const n = length.trim() === '' ? null : Number(length);
    // The language only when it changed: a board from before lot 6 that never chose one keeps
    // its AI writing in the language of the material.
    const err = dispatch({ op: 'updateWriting', patch: { preset, citations, style, length: n, ...(language !== writing.language ? { language } : {}), subtitle, authors: authors.filter((a) => a.name.trim() || a.affiliation?.trim()), abstract } });
    if (err) { setError(err); return; }
    onClose();
  }

  if (!open) return null;
  return (
    <SidePanel title={t('Writing settings')} onClose={onClose} className="panel--settings">
      <form className="form" onSubmit={save}>
        <fieldset className="choices">
          <legend>{t('Under the title')}</legend>
          <Field label={t('Subtitle')} htmlFor="ws-subtitle">
            <input id="ws-subtitle" value={subtitle} maxLength={WRITING_LIMITS.subtitle} onChange={(e) => setSubtitle(e.target.value)} />
          </Field>
          <fieldset className="authors-edit">
            <legend>{t('Authors')}</legend>
            <p className="muted">{t('In the order they should read. Authors who share an affiliation give it the same way: it is written once, numbered when there are several.')}</p>
            {authors.map((a, i) => (
              <div key={i} className="authors-edit__row">
                <input aria-label={t('Name of author {n}', { n: i + 1 })} placeholder={t('Name')} value={a.name} maxLength={WRITING_LIMITS.author}
                  onChange={(e) => setAuthors(authors.map((x, j) => (j === i ? { ...x, name: e.target.value } : x)))} />
                <input aria-label={t('Affiliation of author {n}', { n: i + 1 })} placeholder={t('Affiliation (optional)')} value={a.affiliation ?? ''} maxLength={WRITING_LIMITS.affiliation}
                  onChange={(e) => setAuthors(authors.map((x, j) => (j === i ? { ...x, affiliation: e.target.value } : x)))} />
                <IconButton label={t('Move up')} disabled={i === 0} onClick={() => setAuthors(swap(authors, i, i - 1))}><ArrowUp size={15} /></IconButton>
                <IconButton label={t('Move down')} disabled={i === authors.length - 1} onClick={() => setAuthors(swap(authors, i, i + 1))}><ArrowDown size={15} /></IconButton>
                <IconButton label={t('Remove')} onClick={() => setAuthors(authors.filter((_, j) => j !== i))}><Trash2 size={15} /></IconButton>
              </div>
            ))}
            {authors.length < WRITING_LIMITS.authorCount && (
              <Button size="sm" onClick={() => setAuthors([...authors, { name: '' }])}><Plus size={15} /> {authors.length ? t('Add a co-author') : t('Add an author')}</Button>
            )}
          </fieldset>
          <Field label={t('Abstract')} htmlFor="ws-abstract" hint={t('Shown before the first section, under its own heading. Markdown, like a capsule’s text.')}>
            <textarea id="ws-abstract" rows={5} value={abstract} maxLength={WRITING_LIMITS.abstract} onChange={(e) => setAbstract(e.target.value)} />
          </Field>
        </fieldset>
        <fieldset className="choices">
          <legend>{t('What you are writing')}</legend>
          {PRESETS.map((p) => (
            <label key={p.id} className="choice">
              <input type="radio" name="preset" checked={preset === p.id}
                onChange={() => { setPreset(p.id); setCitations(p.citations); }} />
              <span><strong>{t(p.label)}</strong><span className="muted">{t(p.help)}</span></span>
            </label>
          ))}
        </fieldset>
        <p className="muted">{t('Changing it changes the layout and the exports, not the board: add the sections you need on the board.')}</p>
        <fieldset className="choices">
          <legend>{t('Citations')}</legend>
          {CITATION_STYLES.map((c) => (
            <label key={c.id} className="choice">
              <input type="radio" name="citations" checked={citations === c.id} onChange={() => setCitations(c.id)} />
              <span><strong>{t(c.label)}</strong><span className="muted">{t(c.help)}</span></span>
            </label>
          ))}
        </fieldset>
        <Field label={t('Language')} htmlFor="ws-language" hint={t('What the piece is written in: the published page, the exports, new charts’ numbers and dates, and what AI apps write in.')}>
          <select id="ws-language" value={language} onChange={(e) => setLanguage(e.target.value as PieceLang)}>
            {PIECE_LANGS.map((l) => <option key={l.id} value={l.id}>{l.label}</option>)}
          </select>
        </Field>
        <Field label={t('Style')} htmlFor="ws-style" hint={t('For AI apps and your AI: who reads the piece, its tone, what to avoid.')}>
          <textarea id="ws-style" rows={3} value={style} maxLength={WRITING_LIMITS.style} onChange={(e) => setStyle(e.target.value)}
            placeholder={t('For a general audience. Short sentences, no jargon.')} />
        </Field>
        <Field label={t('Target length, in words')} htmlFor="ws-length" hint={t('Leave empty for none.')}>
          <input id="ws-length" type="number" inputMode="numeric" min={1} max={WRITING_LIMITS.length} step={1} value={length} onChange={(e) => setLength(e.target.value)} />
        </Field>
        {error && <p className="form-error" role="alert">{error}</p>}
        <div className="row row--end panel__foot">
          <Button onClick={onClose}>{t('Cancel')}</Button>
          <Button type="submit" variant="primary">{t('Save')}</Button>
        </div>
      </form>
    </SidePanel>
  );
}

const swap = <T,>(list: readonly T[], i: number, j: number): T[] => {
  const out = [...list];
  [out[i], out[j]] = [out[j], out[i]];
  return out;
};
