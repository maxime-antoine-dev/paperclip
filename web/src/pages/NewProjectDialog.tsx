import { useEffect, useState, type FormEvent } from 'react';
import { useNavigate } from 'react-router';
import { Button, Dialog, Field, useToast } from '../components/ui.tsx';
import { client, unwrap, formBody, errorText } from '../server/client.ts';
import { lang, t, tn } from '../lib/i18n.ts';
import { newId, type Board } from '@paperclip/core/model';
import { PRESETS, presetTopics, type PresetId } from '@paperclip/core/writing';

const IMAGE_RE = /\.(png|jpe?g|gif|webp|avif)$/i;

/**
 * Creates a project from a template, or imports a board file: a paperclip export or the
 * board.json of the original local app. Images selected with the file are uploaded and
 * attached to the capsules that name them.
 */
export function NewProjectDialog({ mode, onClose }: { mode: null | 'new' | 'import'; onClose: () => void }) {
  const navigate = useNavigate();
  const toast = useToast();
  const [title, setTitle] = useState('');
  const [template, setTemplate] = useState<PresetId>('article');
  const [files, setFiles] = useState<File[]>([]);
  const [busy, setBusy] = useState('');
  const [error, setError] = useState('');

  useEffect(() => {
    if (mode) { setTitle(''); setFiles([]); setError(''); setBusy(''); }
  }, [mode]);

  const jsonFile = files.find((f) => f.name.toLowerCase().endsWith('.json'));
  const images = files.filter((f) => IMAGE_RE.test(f.name));

  async function submit(e: FormEvent) {
    e.preventDefault();
    setError('');
    try {
      if (mode === 'import') {
        if (!jsonFile) { setError(t('Choose a .json board file.')); return; }
        setBusy(t('Reading the file…'));
        let raw: unknown;
        try { raw = JSON.parse(await jsonFile.text()); } catch { setError(t('This file is not valid JSON.')); setBusy(''); return; }
        setBusy(t('Creating the project…'));
        const r = await unwrap(client.POST('/api/projects', {
          body: { title: title.trim() || undefined, import: raw as Record<string, unknown> },
        }));
        if (images.length) await attachImages(r.project.id, images, setBusy);
        if (r.warnings.length) toast(tn(r.warnings.length, 'Imported with {n} adjustment: {first}', 'Imported with {n} adjustments: {first}', { first: r.warnings[0] }));
        onClose();
        navigate(`/p/${r.project.id}`);
      } else {
        setBusy(t('Creating the project…'));
        // A new piece is written in the interface's language until its settings say otherwise (lot 6).
        const r = await unwrap(client.POST('/api/projects', { body: { title, template, language: lang } }));
        onClose();
        navigate(`/p/${r.project.id}`);
      }
    } catch (err) {
      setError(errorText(err));
      setBusy('');
    }
  }

  return (
    <Dialog open={mode !== null} onClose={onClose} title={mode === 'import' ? t('Import a board') : t('New project')}>
      <form className="form" onSubmit={submit}>
        {mode === 'import' ? (
          <>
            <Field label={t('Board file and its images')} htmlFor="np-files"
              hint={t('A .paperclip.json export, or the board.json of the original local board. Add the image files at the same time to attach them.')}>
              <input id="np-files" type="file" multiple accept=".json,application/json,image/*" onChange={(e) => setFiles([...(e.target.files ?? [])])} />
            </Field>
            {files.length > 0 && (
              <p className="muted">{jsonFile ? t('Board: {file}', { file: jsonFile.name }) : t('No .json file selected.')}{images.length ? ` · ${tn(images.length, '{n} image', '{n} images')}` : ''}</p>
            )}
            <Field label={t('Title')} htmlFor="np-title" hint={t('Leave empty to keep the title stored in the file.')}>
              <input id="np-title" value={title} maxLength={160} onChange={(e) => setTitle(e.target.value)} />
            </Field>
          </>
        ) : (
          <>
            <Field label={t('Title')} htmlFor="np-title">
              <input id="np-title" required autoFocus value={title} maxLength={160} onChange={(e) => setTitle(e.target.value)} placeholder={t('What are you writing?')} />
            </Field>
            <fieldset className="choices">
              <legend>{t('Start with')}</legend>
              {PRESETS.map((p) => (
                <label key={p.id} className="choice">
                  <input type="radio" name="template" value={p.id} checked={template === p.id} onChange={() => setTemplate(p.id)} />
                  <span>
                    <strong>{t(p.label)}</strong>
                    <span className="muted">{t(p.help)}</span>
                    {p.topics.length > 0 && <span className="muted">{presetTopics(p.id, lang).map((x) => x.title).join(' · ')}</span>}
                  </span>
                </label>
              ))}
            </fieldset>
          </>
        )}
        {error && <p className="form-error" role="alert">{error}</p>}
        <div className="row row--end">
          {busy && <span className="muted grow">{busy}</span>}
          <Button onClick={onClose}>{t('Cancel')}</Button>
          <Button type="submit" variant="primary" disabled={Boolean(busy) || (mode === 'new' && !title.trim())}>
            {mode === 'import' ? t('Import') : t('Create')}
          </Button>
        </div>
      </form>
    </Dialog>
  );
}

async function attachImages(projectId: string, images: File[], status: (s: string) => void) {
  const r = await unwrap(client.GET('/api/projects/{id}', { params: { path: { id: projectId } } }));
  const board = r.board as Board;
  const ops: { id: string; op: Record<string, unknown> }[] = [];
  let i = 0;
  for (const file of images) {
    i += 1;
    const users = board.capsules.filter((c) => c.image === file.name);
    if (!users.length) continue;
    status(t('Uploading images ({i} of {n})…', { i, n: images.length }));
    const form = new FormData();
    form.append('file', file);
    const up = await unwrap(client.POST('/api/projects/{id}/files', { params: { path: { id: projectId } }, body: formBody(form) }));
    for (const c of users) ops.push({ id: newId('o'), op: { op: 'updateCapsule', id: c.id, patch: { image: up.ref } } });
  }
  for (let k = 0; k < ops.length; k += 100) {
    await unwrap(client.POST('/api/projects/{id}/ops', { params: { path: { id: projectId } }, body: { since: r.version, ops: ops.slice(k, k + 100) } }));
  }
}
