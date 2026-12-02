// Adding one source by hand: its fields, a document, or both. A source you already have (same
// DOI, ISBN or link) is pointed out before a copy is made.

import { useMemo, useState } from 'react';
import { Paperclip, X } from 'lucide-react';
import { DOCUMENT_ACCEPT, duplicateIndex, findDuplicate, sourceTitle, type LibrarySource, type Source, type SourceFields } from '@paperclip/core/sources';
import { Button, Dialog, useToast } from '../components/ui.tsx';
import { addDocument, addSource } from '../server/library.ts';
import { useSession } from '../lib/session.tsx';
import { t } from '../lib/i18n.ts';
import { documentProblem } from './documents.ts';
import { SourceForm } from './SourceForm.tsx';

type Props = {
  open: boolean;
  onClose: () => void;
  library: LibrarySource[];
  /** Fields to start from, such as a link typed in a picker. */
  initial?: Partial<SourceFields>;
  onAdded?: (s: Source) => void;
  onOpenExisting?: (id: string) => void;
  /** The button next to "You already have this source". */
  existingLabel?: string;
};

export function AddSourceDialog({ open, onClose, library, initial, onAdded, onOpenExisting, existingLabel }: Props) {
  return (
    <Dialog open={open} onClose={onClose} title={t('Add a source')} wide>
      {open && <AddSourceBody onClose={onClose} library={library} initial={initial} onAdded={onAdded} onOpenExisting={onOpenExisting} existingLabel={existingLabel} />}
    </Dialog>
  );
}

function AddSourceBody({ onClose, library, initial, onAdded, onOpenExisting, existingLabel = t('Open it') }: Omit<Props, 'open'>) {
  const toast = useToast();
  const { config } = useSession();
  const [file, setFile] = useState<File | null>(null);
  const [fileError, setFileError] = useState('');
  const [draft, setDraft] = useState<Partial<SourceFields>>(initial ?? {});
  const index = useMemo(() => duplicateIndex(library), [library]);
  const dup = findDuplicate({ doi: draft.doi ?? '', isbn: draft.isbn ?? '', url: draft.url ?? '' }, index);

  function pick(f: File | undefined) {
    if (!f) return;
    const problem = documentProblem(f, config?.limits?.document);
    setFileError(problem ?? '');
    setFile(problem ? null : f);
  }

  async function submit(fields: Partial<SourceFields>) {
    const r = file ? await addDocument(file, fields) : await addSource(fields);
    toast(t('“{title}” is in your library.', { title: sourceTitle(r.source) }));
    onAdded?.(r.source);
    onClose();
  }

  const top = (
    <>
      <div className="field">
        <span className="field__label">{t('Document')}</span>
        {file ? (
          <div className="row">
            <span className="pill"><Paperclip size={12} /> {file.name}</span>
            <Button size="sm" variant="ghost" onClick={() => setFile(null)}><X size={14} /> {t('Remove')}</Button>
          </div>
        ) : (
          <label className="btn btn--sm source-form__file">
            <Paperclip size={15} /> {t('Attach a file')}
            <input type="file" accept={DOCUMENT_ACCEPT} hidden onChange={(e) => pick(e.target.files?.[0])} />
          </label>
        )}
        <span className="field__hint">{t('Optional. A PDF, an image, a Word or text file, a table, an EPUB or audio.')}</span>
        {fileError && <p className="form-error" role="alert">{fileError}</p>}
      </div>
      {dup && (
        <div className="callout callout--warning">
          <p>
            {t('You already have this source:')} <strong>{sourceTitle(dup)}</strong>.{' '}
            {onOpenExisting && <Button size="sm" variant="ghost" onClick={() => { onClose(); onOpenExisting(dup.id); }}>{existingLabel}</Button>}
          </p>
        </div>
      )}
    </>
  );

  return <SourceForm initial={initial ?? {}} mode="add" file={file} top={top} onSubmit={submit} onCancel={onClose} onDraft={setDraft} />;
}
