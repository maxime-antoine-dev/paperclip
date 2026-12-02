// Prompts (lot 4): the built-in ones, yours, and those shared with the project. Yours stay
// private until you share one with a project you can edit; its members can then run it.
// A built-in prompt is copied to be changed.

import { useEffect, useRef, useState, type FormEvent } from 'react';
import { Copy, Pencil, Plus, Trash2 } from 'lucide-react';
import { PROMPT_ANSWERS, PROMPT_LIMITS, PROMPT_SCOPES, PROMPT_VARIABLES, type PromptAnswer, type PromptScope } from '@paperclip/core/prompts';
import { Button, Dialog, Field, IconButton, useToast } from '../components/ui.tsx';
import { t } from '../lib/i18n.ts';
import { errorText } from '../server/client.ts';
import { deletePrompt, savePrompt, type CustomPrompt } from '../server/writing.ts';

type Shown = { id: string; name: string; help: string; scope: PromptScope[]; answers: PromptAnswer; body: string };
/** `projectId`: the project it is shared with, which may be another one than this. */
type Draft = { id: string | null; name: string; body: string; scope: PromptScope[]; answers: PromptAnswer; projectId: string | null; projectTitle: string | null };

const SCOPE_LABEL = Object.fromEntries(PROMPT_SCOPES.map((s) => [s.id, t(s.label)])) as Record<PromptScope, string>;
const ANSWER_LABEL = Object.fromEntries(PROMPT_ANSWERS.map((a) => [a.id, t(a.label)])) as Record<PromptAnswer, string>;

export function PromptsDialog({ open, onClose, projectId, canShare, builtIn, custom }: {
  open: boolean; onClose: () => void; projectId: string; canShare: boolean; builtIn: readonly Shown[]; custom: readonly CustomPrompt[];
}) {
  const toast = useToast();
  const [draft, setDraft] = useState<Draft | null>(null);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState('');
  const [shown, setShown] = useState<string | null>(null);
  const body = useRef<HTMLTextAreaElement>(null);

  useEffect(() => { if (open) { setDraft(null); setError(''); setShown(null); } }, [open]);

  const edit = (d: Draft) => { setDraft(d); setError(''); };
  const copyOf = (p: Shown): Draft => ({ id: null, name: t('{name} (mine)', { name: p.name }).slice(0, PROMPT_LIMITS.name), body: p.body, scope: [...p.scope], answers: p.answers, projectId: null, projectTitle: null });

  function insert(variable: string) {
    if (!draft) return;
    const el = body.current;
    const token = `{{${variable}}}`;
    const at = el?.selectionStart ?? draft.body.length;
    const to = el?.selectionEnd ?? at;
    const next = draft.body.slice(0, at) + token + draft.body.slice(to);
    if (next.length > PROMPT_LIMITS.body) return;
    setDraft({ ...draft, body: next });
    requestAnimationFrame(() => { el?.focus(); el?.setSelectionRange(at + token.length, at + token.length); });
  }

  async function save(e: FormEvent) {
    e.preventDefault();
    if (!draft) return;
    setBusy(true);
    setError('');
    try {
      await savePrompt(draft.id, { name: draft.name, body: draft.body, scope: draft.scope, answers: draft.answers, projectId: draft.projectId });
      setDraft(null);
    } catch (err) {
      setError(errorText(err));
    } finally {
      setBusy(false);
    }
  }

  async function remove(p: CustomPrompt) {
    try {
      await deletePrompt(p.id);
      toast(t('“{name}” was deleted.', { name: p.name }));
    } catch (err) {
      toast(errorText(err));
    }
  }

  const toggleScope = (s: PromptScope) => draft && setDraft({ ...draft, scope: draft.scope.includes(s) ? draft.scope.filter((x) => x !== s) : [...draft.scope, s] });

  if (draft) {
    return (
      <Dialog open={open} onClose={onClose} title={draft.id ? t('Edit the prompt') : t('New prompt')} wide>
        <form className="form" onSubmit={save}>
          <Field label={t('Name')} htmlFor="pr-name">
            <input id="pr-name" required autoFocus value={draft.name} maxLength={PROMPT_LIMITS.name} onChange={(e) => setDraft({ ...draft, name: e.target.value })} />
          </Field>
          <Field label={t('What to ask')} htmlFor="pr-body" hint={t('The variables are filled in when the prompt runs. The capsules are always given, with their ids.')}>
            <textarea id="pr-body" ref={body} required rows={8} value={draft.body} maxLength={PROMPT_LIMITS.body}
              onChange={(e) => setDraft({ ...draft, body: e.target.value })} />
          </Field>
          <div className="chips" role="group" aria-label={t('Insert a variable')}>
            {PROMPT_VARIABLES.map((v) => (
              <button key={v.id} type="button" className="chip" title={t(v.help)} onClick={() => insert(v.id)}>{`{{${v.id}}}`}</button>
            ))}
          </div>
          <fieldset className="choices choices--row">
            <legend>{t('Runs on')}</legend>
            {PROMPT_SCOPES.map((s) => (
              <label key={s.id} className="check">
                <input type="checkbox" checked={draft.scope.includes(s.id)} onChange={() => toggleScope(s.id)} /> {t(s.label)}
              </label>
            ))}
          </fieldset>
          <fieldset className="choices">
            <legend>{t('The answer')}</legend>
            {PROMPT_ANSWERS.map((a) => (
              <label key={a.id} className="choice">
                <input type="radio" name="answers" checked={draft.answers === a.id} onChange={() => setDraft({ ...draft, answers: a.id })} />
                <span><strong>{t(a.label)}</strong><span className="muted">{t(a.help)}</span></span>
              </label>
            ))}
          </fieldset>
          {canShare && (
            <label className="check">
              <input type="checkbox" checked={draft.projectId === projectId}
                onChange={(e) => setDraft({ ...draft, projectId: e.target.checked ? projectId : null, projectTitle: null })} />
              {t('Share it with this project: its members can run it, only you change it.')}
            </label>
          )}
          {draft.projectId && draft.projectId !== projectId && (
            <p className="muted">{t('Shared with “{project}”.', { project: draft.projectTitle ?? t('another project') })}{canShare ? ` ${t('Sharing it here stops sharing it there.')}` : ''}</p>
          )}
          {error && <p className="form-error" role="alert">{error}</p>}
          <div className="row row--end">
            <Button onClick={() => setDraft(null)}>{t('Back')}</Button>
            <Button type="submit" variant="primary" disabled={busy || !draft.name.trim() || !draft.body.trim() || !draft.scope.length}>{t('Save')}</Button>
          </div>
        </form>
      </Dialog>
    );
  }

  const row = (p: Shown, actions: React.ReactNode, meta: string) => (
    <li key={p.id} className="prompt">
      <div className="prompt__head">
        <button type="button" className="prompt__name" aria-expanded={shown === p.id} onClick={() => setShown(shown === p.id ? null : p.id)}>{p.name}</button>
        <span className="prompt__actions">{actions}</span>
      </div>
      <p className="muted">{meta}</p>
      {shown === p.id && <pre className="prompt__body">{p.body}</pre>}
    </li>
  );
  const meta = (p: Shown, extra = '') => [p.help, `${p.scope.map((s) => SCOPE_LABEL[s].toLowerCase()).join(', ')}`, ANSWER_LABEL[p.answers], extra].filter(Boolean).join(' · ');

  return (
    <Dialog open={open} onClose={onClose} title={t('Prompts')} wide>
      <div className="form">
        <div className="row">
          <p className="muted grow">{t('Run a prompt from a block, a section or the whole piece. Its answers come as suggestions, to accept or reject.')}</p>
          <Button variant="primary" onClick={() => edit({ id: null, name: '', body: '', scope: ['block', 'topic'], answers: 'text', projectId: null, projectTitle: null })}><Plus size={16} /> {t('New prompt')}</Button>
        </div>
        {custom.length > 0 && (
          <section>
            <h3 className="prompts__title">{t("Yours and the project's")}</h3>
            <ul className="prompts">
              {custom.map((p) => row(
                { ...p, help: '' },
                p.mine
                  ? <>
                    <IconButton label={t('Edit “{name}”', { name: p.name })} onClick={() => edit({ id: p.id, name: p.name, body: p.body, scope: [...p.scope], answers: p.answers, projectId: p.projectId, projectTitle: p.projectTitle })}><Pencil size={15} /></IconButton>
                    <IconButton label={t('Delete “{name}”', { name: p.name })} onClick={() => void remove(p)}><Trash2 size={15} /></IconButton>
                  </>
                  : <IconButton label={t('Copy “{name}” to change it', { name: p.name })} onClick={() => edit(copyOf({ ...p, help: '' }))}><Copy size={15} /></IconButton>,
                meta({ ...p, help: '' }, p.mine ? (p.projectId ? (p.projectId === projectId ? t('shared with this project') : t('shared with {project}', { project: p.projectTitle ?? t('a project') })) : t('private')) : t('shared by {name}', { name: p.owner.name })),
              ))}
            </ul>
          </section>
        )}
        <section>
          <h3 className="prompts__title">{t('Built in')}</h3>
          <ul className="prompts">
            {builtIn.map((p) => row(p, <IconButton label={t('Copy “{name}” to change it', { name: p.name })} onClick={() => edit(copyOf(p))}><Copy size={15} /></IconButton>, meta(p)))}
          </ul>
        </section>
      </div>
    </Dialog>
  );
}
