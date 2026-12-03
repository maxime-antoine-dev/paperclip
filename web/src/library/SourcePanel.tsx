// One source of your library in the side panel: read it, edit it, manage its document,
// delete it.

import { useEffect, useRef, useState } from 'react';
import { Link } from 'react-router';
import { EyeOff, MoreHorizontal, Paperclip, Pencil, Trash2, X } from 'lucide-react';
import { DOCUMENT_ACCEPT, SOURCE_KIND_LABEL, sourceHref, sourceTitle, type LibrarySource } from '@paperclip/core/sources';
import { Button, IconButton, Menu, MenuItem, useFocusReturn, useToast, Mark } from '../components/ui.tsx';
import { errorText } from '../server/client.ts';
import { deleteSource, documentUrl, removeDocument, replaceDocument, updateSource } from '../server/library.ts';
import { useSession } from '../lib/session.tsx';
import { ago } from '../lib/format.ts';
import { t, tn } from '../lib/i18n.ts';
import { documentProblem } from './documents.ts';
import { DocumentLink, SourceKindTag, isImageFile } from './SourceBits.tsx';
import { SourceTextState } from './SourceText.tsx';
import { SourceForm } from './SourceForm.tsx';

export function SourcePanel({ source, onClose }: { source: LibrarySource; onClose: () => void }) {
  const [editing, setEditing] = useState(false);
  const ref = useRef<HTMLElement>(null);
  useFocusReturn(source.id, ref);

  useEffect(() => { setEditing(false); }, [source.id]);
  useEffect(() => {
    ref.current?.querySelector<HTMLElement>('[data-autofocus]')?.focus();
    const onKey = (e: KeyboardEvent) => {
      if (e.key !== 'Escape' || document.querySelector('dialog[open], .menu__list')) return;
      if (editing) setEditing(false); else onClose();
    };
    document.addEventListener('keydown', onKey);
    return () => document.removeEventListener('keydown', onKey);
  }, [editing, source.id, onClose]);

  return (
    <>
      <div className="panel-backdrop" onClick={onClose} aria-hidden="true" />
      <aside className="panel" ref={ref} aria-label={sourceTitle(source)}>
        {editing ? (
          <>
          <div className="panel__head">
            <h2 className="panel__heading">{t('Edit source')}</h2>
            <IconButton label={t('Cancel')} onClick={() => setEditing(false)}><X size={18} /></IconButton>
          </div>
          <div className="panel__inner">
            <SourceForm initial={source} mode="edit" sourceId={source.id} onCancel={() => setEditing(false)}
              onSubmit={async (patch) => { if (Object.keys(patch).length) await updateSource(source.id, patch); setEditing(false); }} />
          </div>
          </>
        ) : (
          <SourceView s={source} onEdit={() => setEditing(true)} onClose={onClose} />
        )}
      </aside>
    </>
  );
}

function SourceView({ s, onEdit, onClose }: { s: LibrarySource; onEdit: () => void; onClose: () => void }) {
  const toast = useToast();
  const { config } = useSession();
  const [busy, setBusy] = useState(false);
  const [confirm, setConfirm] = useState(false);
  const href = sourceHref(s);
  const doc = s.file ? documentUrl(s.id, null) : null;

  async function run(what: () => Promise<unknown>, done?: string) {
    setBusy(true);
    try { await what(); if (done) toast(done); } catch (e) { toast(errorText(e)); } finally { setBusy(false); }
  }

  function replace(f: File | undefined) {
    if (!f) return;
    const problem = documentProblem(f, config?.limits?.document);
    if (problem) { toast(problem); return; }
    void run(() => replaceDocument(s.id, f), s.file ? t('Document replaced.') : t('Document attached.'));
  }

  return (
    <>
    <div className="panel__head">
      <SourceKindTag kind={s.kind} unsure={s.kindUnsure} />
      <span className="grow" />
      <Menu label={t('More')} icon={<MoreHorizontal size={18} />}>
        {(close) => (
          <>
            <MenuItem onClick={() => { close(); onEdit(); }}><Pencil size={16} /> {t('Edit')}</MenuItem>
            <MenuItem danger onClick={() => { close(); setConfirm(true); }}><Trash2 size={16} /> {t('Delete')}</MenuItem>
          </>
        )}
      </Menu>
      <IconButton label={t('Close')} onClick={onClose}><X size={18} /></IconButton>
    </div>
    <div className="panel__inner">
      <h2 className="panel__title" tabIndex={-1} data-autofocus>{sourceTitle(s)}</h2>
      {s.authors.length > 0 && <p className="panel__meta">{s.authors.join('; ')}</p>}
      {confirm && (
        <div className="confirm" role="alert">
          <p>
            {s.file ? t('Delete this source and its document? This cannot be undone.') : t('Delete this source? This cannot be undone.')}
            {s.projects.length > 0 && <> {tn(s.projects.length, 'Capsules in {n} project cite it: they keep their text but lose the citation.', 'Capsules in {n} projects cite it: they keep their text but lose the citation.')}</>}
          </p>
          <div className="row">
            <Button size="sm" variant="danger-solid" disabled={busy}
              onClick={() => run(async () => { await deleteSource(s.id); onClose(); }, t('Source deleted.'))}>{t('Delete')}</Button>
            <Button size="sm" onClick={() => setConfirm(false)}>{t('Cancel')}</Button>
          </div>
        </div>
      )}

      {s.kindUnsure && (
        <div className="callout">
          <div>
            <p>{s.file ? t('“{kind}” is a guess from the file. Is it right?', { kind: t(SOURCE_KIND_LABEL[s.kind]) })
              : s.url ? t('“{kind}” is a guess from the link. Is it right?', { kind: t(SOURCE_KIND_LABEL[s.kind]) })
                : t('“{kind}” is a guess from what was known. Is it right?', { kind: t(SOURCE_KIND_LABEL[s.kind]) })}</p>
            <div className="row">
              <Button size="sm" disabled={busy} onClick={() => run(() => updateSource(s.id, { kindUnsure: false }))}>{t('Yes, keep it')}</Button>
              <Button size="sm" variant="ghost" onClick={onEdit}>{t('Change the kind')}</Button>
            </div>
          </div>
        </div>
      )}
      {s.check && (
        <div className="callout callout--check">
          <Mark kind="check" bare />
          <p><strong>{t('To check:')} </strong>{s.check}</p>
        </div>
      )}

      <section>
        <h3>{t('Citation')}</h3>
        <dl className="facts">
          {s.year != null && <><dt>{t('Year')}</dt><dd>{s.year}</dd></>}
          {s.publishedIn && <><dt>{t('Published in')}</dt><dd>{s.publishedIn}</dd></>}
          {s.publisher && <><dt>{t('Publisher')}</dt><dd>{s.publisher}</dd></>}
          {s.pages && <><dt>{t('Pages')}</dt><dd>{s.pages}</dd></>}
          {s.doi && <><dt>DOI</dt><dd className="mono">{s.doi}</dd></>}
          {s.isbn && <><dt>ISBN</dt><dd className="mono">{s.isbn}</dd></>}
          {s.url && <><dt>{t('Link')}</dt><dd>{/^https?:\/\//i.test(s.url) ? <a href={s.url} target="_blank" rel="noopener noreferrer">{s.url}</a> : s.url}</dd></>}
          {s.accessed && <><dt>{t('Accessed')}</dt><dd>{s.accessed}</dd></>}
        </dl>
        {href && !s.url && <a href={href} target="_blank" rel="noopener noreferrer">{t('Open the DOI')}</a>}
        {s.tags.length > 0 && <p className="row">{s.tags.map((t) => <span key={t} className="tag">{t}</span>)}</p>}
      </section>

      <section>
        <h3>{t('Document')}</h3>
        {s.file && doc ? (
          <>
            {isImageFile(s.file) && <figure className="figure"><a href={doc} target="_blank" rel="noopener noreferrer"><img src={doc} alt={sourceTitle(s)} loading="lazy" /></a></figure>}
            <DocumentLink file={s.file} url={doc} />
            <SourceTextState s={s} />
          </>
        ) : <p className="panel__meta">{t('No document stored.')}</p>}
        <div className="row">
          <label className={`btn btn--sm${busy ? ' is-disabled' : ''}`}>
            <Paperclip size={15} /> {s.file ? t('Replace') : t('Attach a file')}
            <input type="file" accept={DOCUMENT_ACCEPT} hidden disabled={busy} onChange={(e) => { replace(e.target.files?.[0]); e.target.value = ''; }} />
          </label>
          {s.file && <Button size="sm" variant="ghost" disabled={busy} onClick={() => run(() => removeDocument(s.id), t('Document removed.'))}>{t('Remove the document')}</Button>}
        </div>
      </section>

      {s.note && (
        <section>
          <h3>{t('Note')} <span className="muted">{t('(only you)')}</span></h3>
          <p className="detail">{s.note}</p>
        </section>
      )}

      <section>
        <h3>{t('Cited in')}</h3>
        {s.projects.length ? (
          <ul className="plain-list">
            {s.projects.map((p) => <li key={p.id}><Link to={`/p/${p.id}`}>{p.title}</Link></li>)}
          </ul>
        ) : <p className="panel__meta">{t('No project cites it yet.')}</p>}
        {s.visibility === 'private' && <p className="panel__meta"><EyeOff size={13} /> {t('Hidden from friends.')}</p>}
        <p className="panel__meta">
          {s.updatedAt !== s.createdAt
            ? t('Added {added}, changed {changed}.', { added: ago(s.createdAt), changed: ago(s.updatedAt) })
            : t('Added {added}.', { added: ago(s.createdAt) })}
        </p>
      </section>
    </div>
    </>
  );
}
