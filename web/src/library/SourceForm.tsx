// The fields of a source, to add one or edit it. Authors are one per line and tags are
// separated by commas; everything else is a plain field. The server cleans and checks them.

import { useState, type FormEvent, type ReactNode } from 'react';
import { SOURCE_KINDS, SOURCE_KIND_LABEL, guessKind, type SourceFields, type SourceKindId } from '@paperclip/core/sources';
import { Button, Field } from '../components/ui.tsx';
import { errorText } from '../server/client.ts';
import { t } from '../lib/i18n.ts';
import { FormatWithAi } from '../ai/FormatWithAi.tsx';

type Draft = {
  kind: SourceKindId | '';
  title: string; authors: string; year: string; publishedIn: string; publisher: string;
  doi: string; isbn: string; url: string; accessed: string; pages: string; tags: string;
  note: string; check: string; hidden: boolean;
};

function draftOf(s: Partial<SourceFields>, chooseKind: boolean): Draft {
  return {
    kind: chooseKind ? s.kind ?? 'other' : '',
    title: s.title ?? '', authors: (s.authors ?? []).join('\n'), year: s.year == null ? '' : String(s.year),
    publishedIn: s.publishedIn ?? '', publisher: s.publisher ?? '', doi: s.doi ?? '', isbn: s.isbn ?? '', url: s.url ?? '',
    accessed: s.accessed ?? '', pages: s.pages ?? '', tags: (s.tags ?? []).join(', '), note: s.note ?? '', check: s.check ?? '',
    hidden: s.visibility === 'private',
  };
}

const lines = (s: string) => s.split('\n').map((x) => x.trim()).filter(Boolean);
const commas = (s: string) => s.split(',').map((x) => x.trim()).filter(Boolean);

/** The fields as the API takes them. An empty kind is left out, so the server guesses it. */
function fieldsOf(d: Draft): Partial<SourceFields> {
  const year = d.year.trim();
  const out: Partial<SourceFields> = {
    title: d.title.trim(), authors: lines(d.authors), year: year ? Number(year) : null,
    publishedIn: d.publishedIn.trim(), publisher: d.publisher.trim(), doi: d.doi.trim(), isbn: d.isbn.trim(), url: d.url.trim(),
    accessed: d.accessed.trim(), pages: d.pages.trim(), tags: commas(d.tags), note: d.note, check: d.check.trim(),
    visibility: d.hidden ? 'private' : 'friends',
  };
  if (d.kind) out.kind = d.kind;
  return out;
}

/** Only what changed, so an edit never rewrites a field someone else just set. */
function changes(before: Partial<SourceFields>, after: Partial<SourceFields>): Partial<SourceFields> {
  const out: Record<string, unknown> = {};
  for (const [k, v] of Object.entries(after)) {
    if (JSON.stringify(v) !== JSON.stringify((before as Record<string, unknown>)[k])) out[k] = v;
  }
  return out as Partial<SourceFields>;
}

type Props = {
  /** The source being edited, or the fields to start a new one from. */
  initial: Partial<SourceFields>;
  mode: 'add' | 'edit';
  /** For a new source holding a document: helps guess the kind. */
  file?: File | null;
  /** Shown above the fields (a file picker, a duplicate warning...). */
  top?: ReactNode;
  onSubmit: (fields: Partial<SourceFields>) => Promise<void>;
  onCancel: () => void;
  /** Called on each change, for duplicate checks while typing. */
  onDraft?: (fields: Partial<SourceFields>) => void;
  /** The saved source being edited, which the AI can then read and fix (lot 3). */
  sourceId?: string;
};

export function SourceForm({ initial, mode, file, top, onSubmit, onCancel, onDraft, sourceId }: Props) {
  const [d, setD] = useState<Draft>(() => draftOf(initial, mode === 'edit'));
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState('');
  const set = <K extends keyof Draft>(k: K, v: Draft[K]) => {
    const next = { ...d, [k]: v };
    setD(next);
    onDraft?.(fieldsOf(next));
  };
  /** Fields the AI proposed and the person took: merged into what they typed. */
  const take = (patch: Partial<SourceFields>) => {
    const merged = { ...fieldsOf(d), ...patch };
    const next = { ...draftOf(merged, true), kind: patch.kind ?? d.kind };
    setD(next);
    onDraft?.(fieldsOf(next));
  };
  const guess = guessKind({ doi: d.doi, isbn: d.isbn, url: d.url, fileName: file?.name, mime: file?.type });

  async function submit(e: FormEvent) {
    e.preventDefault();
    // React passes events up through portals: from the capsule form's picker, this form's
    // submit would otherwise submit the capsule too.
    e.stopPropagation();
    const fields = fieldsOf(d);
    if (!fields.title && !fields.url && !file) { setError(t('Give it a title or a link.')); return; }
    if (d.year.trim() && !/^-?\d{1,4}$/.test(d.year.trim())) { setError(t('The year should be a number, like 2019.')); return; }
    setBusy(true);
    setError('');
    try {
      await onSubmit(mode === 'edit' ? changes(initial, fields) : fields);
    } catch (err) {
      setError(errorText(err));
      setBusy(false);
    }
  }

  const id = (k: string) => `src-${k}`;
  return (
    <form className="form source-form" onSubmit={submit} noValidate>
      {top}
      {(mode === 'add' || sourceId) && <FormatWithAi sourceId={mode === 'edit' ? sourceId : undefined} current={fieldsOf(d)} onApply={take} />}
      <Field label={t('Title')} htmlFor={id('title')} hint={file && !d.title ? t('Leave it empty to use the file name.') : undefined}>
        <input id={id('title')} data-autofocus value={d.title} maxLength={500} onChange={(e) => set('title', e.target.value)} />
      </Field>
      <Field label={t('Link')} htmlFor={id('url')}>
        <input id={id('url')} type="url" inputMode="url" value={d.url} placeholder="https://…" onChange={(e) => set('url', e.target.value)} />
      </Field>
      <Field label={t('Kind')} htmlFor={id('kind')}
        hint={!d.kind ? (guess.sure
          ? t('Guessed: {kind}. Pick one to settle it.', { kind: t(SOURCE_KIND_LABEL[guess.kind]) })
          : t('Guessed: {kind}, unsure. Pick one to settle it.', { kind: t(SOURCE_KIND_LABEL[guess.kind]) })) : undefined}>
        <select id={id('kind')} value={d.kind} onChange={(e) => set('kind', e.target.value as Draft['kind'])}>
          {mode === 'add' && <option value="">{t('Guess from the link, DOI, ISBN or file')}</option>}
          {SOURCE_KINDS.map((k) => <option key={k.id} value={k.id}>{t(k.label)}</option>)}
        </select>
      </Field>
      <Field label={t('Authors')} htmlFor={id('authors')} hint={t('One per line: a person or an organisation.')}>
        <textarea id={id('authors')} rows={2} value={d.authors} onChange={(e) => set('authors', e.target.value)} />
      </Field>
      <div className="source-form__grid">
        <Field label={t('Year')} htmlFor={id('year')}>
          <input id={id('year')} inputMode="numeric" value={d.year} maxLength={5} onChange={(e) => set('year', e.target.value)} />
        </Field>
        <Field label={t('Pages')} htmlFor={id('pages')}>
          <input id={id('pages')} value={d.pages} maxLength={60} placeholder="12–34" onChange={(e) => set('pages', e.target.value)} />
        </Field>
      </div>
      <Field label={t('Published in')} htmlFor={id('publishedIn')} hint={t('The journal, newspaper or website, or the book a chapter is in.')}>
        <input id={id('publishedIn')} value={d.publishedIn} maxLength={300} onChange={(e) => set('publishedIn', e.target.value)} />
      </Field>
      <Field label={t('Publisher')} htmlFor={id('publisher')}>
        <input id={id('publisher')} value={d.publisher} maxLength={300} onChange={(e) => set('publisher', e.target.value)} />
      </Field>
      <div className="source-form__grid">
        <Field label="DOI" htmlFor={id('doi')}>
          <input id={id('doi')} value={d.doi} maxLength={200} placeholder="10.…" onChange={(e) => set('doi', e.target.value)} />
        </Field>
        <Field label="ISBN" htmlFor={id('isbn')}>
          <input id={id('isbn')} value={d.isbn} maxLength={40} onChange={(e) => set('isbn', e.target.value)} />
        </Field>
      </div>
      <Field label={t('Accessed')} htmlFor={id('accessed')} hint={t('When you read a web page.')}>
        <input id={id('accessed')} type="date" value={d.accessed} onChange={(e) => set('accessed', e.target.value)} />
      </Field>
      <Field label={t('Tags')} htmlFor={id('tags')} hint={t('Separated by commas.')}>
        <input id={id('tags')} value={d.tags} onChange={(e) => set('tags', e.target.value)} />
      </Field>
      <Field label={t('Note')} htmlFor={id('note')} hint={t('Only you see it, even in shared projects.')}>
        <textarea id={id('note')} rows={3} value={d.note} onChange={(e) => set('note', e.target.value)} />
      </Field>
      <Field label={t('To check')} htmlFor={id('check')} hint={t('What still needs verifying. Empty it once checked.')}>
        <textarea id={id('check')} rows={2} value={d.check} onChange={(e) => set('check', e.target.value)} />
      </Field>
      <label className="check">
        <input type="checkbox" checked={d.hidden} onChange={(e) => set('hidden', e.target.checked)} />
        <span>{t('Hide from friends')} <span className="muted">{t('(your friends do not see it; people in a project that cites it still see the citation)')}</span></span>
      </label>
      {error && <p className="form-error" role="alert">{error}</p>}
      <div className="row panel__actions">
        <Button type="submit" variant="primary" disabled={busy}>{busy ? t('Saving…') : mode === 'add' ? t('Add source') : t('Save changes')}</Button>
        <Button onClick={onCancel}>{t('Cancel')}</Button>
      </div>
    </form>
  );
}
