// Import from a past AI conversation, or from a paperclip library file. Step one gives the
// prompts to copy and takes the answer; step two is the preview: untick what you do not
// want, fix fields, see duplicates and sources with nothing to find them by, pick where it
// all goes, and whether it arrives marked "to check".

import { useMemo, useState } from 'react';
import { useNavigate } from 'react-router';
import { ArrowLeft, ClipboardCopy, FileUp } from 'lucide-react';
import { INBOX, KINDS, type Board, type KindId } from '@paperclip/core/model';
import {
  ImportError, PROMPT_VARIANTS, importPrompt, readImportText,
  type DraftCapsule, type DraftSource, type ImportDraft, type ImportRequest, type PromptVariant,
} from '@paperclip/core/exchange';
import {
  SOURCE_KINDS, duplicateIndex, findDuplicate, hasNoIdentifier, sourceTitle,
  type SourceFields, type SourceKindId,
} from '@paperclip/core/sources';
import { Button, Dialog, Field, onRadioKeys, Spinner, useToast } from '../components/ui.tsx';
import { client, unwrap, errorText } from '../server/client.ts';
import { libraryImported, useLibrary } from '../server/library.ts';
import { useBoard, useProjects } from '../server/projects.ts';
import { t, tn } from '../lib/i18n.ts';
import { SourceLine } from './SourceBits.tsx';

export type ImportStart = { kind: 'library' } | { kind: 'project'; projectId: string; topicId: string };

type Props = {
  open: boolean;
  onClose: () => void;
  defaultTarget: ImportStart;
  /** The board already open, when importing from a project page. */
  board?: Board;
};

export function ImportDialog({ open, onClose, defaultTarget, board }: Props) {
  const [draft, setDraft] = useState<ImportDraft | null>(null);
  // Kept here, so "Change the text" comes back to the answer as it was.
  const [text, setText] = useState('');
  const close = () => { setDraft(null); setText(''); onClose(); };
  return (
    <Dialog open={open} onClose={close} title={draft ? t('Check what comes in') : t('Import sources and capsules')} wide>
      {open && (draft
        ? <Preview draft={draft} onBack={() => setDraft(null)} onDone={close} defaultTarget={defaultTarget} board={board} />
        : <Ask text={text} setText={setText} onRead={setDraft} />)}
    </Dialog>
  );
}

// ---- Step one: the prompt, and the answer ----------------------------------------------------

function Ask({ text, setText, onRead }: { text: string; setText: (t: string) => void; onRead: (d: ImportDraft) => void }) {
  const toast = useToast();
  const [variant, setVariant] = useState<PromptVariant>('sources');
  const [error, setError] = useState('');
  const prompt = useMemo(() => importPrompt(variant), [variant]);

  function read(t: string) {
    try {
      onRead(readImportText(t));
    } catch (e) {
      setError(e instanceof ImportError ? e.message : errorText(e));
    }
  }

  async function copy() {
    try {
      await navigator.clipboard.writeText(prompt);
      toast(t('Prompt copied. Paste it into the conversation.'));
    } catch {
      toast(t('Copying was blocked: select the prompt and copy it by hand.'));
    }
  }

  return (
    <div className="form import">
      <section className="import__step">
        <h3>{t('1. Ask the conversation')}</h3>
        <p className="muted">
          {t('Open a past ChatGPT or Claude conversation, paste this prompt, and it answers with your sources in paperclip’s import format. Nothing is sent to an AI from here.')}
        </p>
        <div className="seg" role="radiogroup" aria-label={t('What to export')} onKeyDown={onRadioKeys}>
          {PROMPT_VARIANTS.map((v) => (
            <button key={v.id} type="button" role="radio" aria-checked={variant === v.id} tabIndex={variant === v.id ? 0 : -1} title={t(v.help)}
              onClick={() => setVariant(v.id)}>{t(v.label)}</button>
          ))}
        </div>
        <p className="field__hint">{t(PROMPT_VARIANTS.find((v) => v.id === variant)?.help ?? '')}</p>
        <textarea className="input import__prompt" readOnly rows={6} value={prompt} aria-label={t('The prompt')} onFocus={(e) => e.target.select()} />
        <div><Button size="sm" onClick={copy}><ClipboardCopy size={15} /> {t('Copy the prompt')}</Button></div>
      </section>

      <section className="import__step">
        <h3>{t('2. Paste its answer')}</h3>
        <textarea className="input" rows={7} value={text} aria-label={t('The answer')}
          placeholder={t('Paste the whole answer. Text around the JSON is fine.')}
          onChange={(e) => { setText(e.target.value); setError(''); }} />
        <p className="field__hint">{t('A paperclip library file (from Export) opens here too.')}</p>
        {error && <p className="form-error" role="alert">{error}</p>}
        <div className="row">
          <Button variant="primary" disabled={!text.trim()} onClick={() => read(text)}>{t('Preview')}</Button>
          <label className="btn">
            <FileUp size={16} /> {t('Choose a file')}
            <input type="file" accept=".json,.txt,application/json,text/plain" hidden
              onChange={async (e) => { const f = e.target.files?.[0]; e.target.value = ''; if (f) { const t = await f.text(); setText(t); read(t); } }} />
          </label>
        </div>
      </section>
    </div>
  );
}

// ---- Step two: the preview -------------------------------------------------------------------

type SourceItem = DraftSource & { keep: boolean; reuse: boolean; editing: boolean };
type CapsuleItem = DraftCapsule & { keep: boolean };
type TopicItem = ImportDraft['topics'][number] & { keep: boolean };
type Where = 'library' | 'project' | 'new-project';

function Preview({ draft, onBack, onDone, defaultTarget, board }: {
  draft: ImportDraft; onBack: () => void; onDone: () => void; defaultTarget: ImportStart; board?: Board;
}) {
  const toast = useToast();
  const navigate = useNavigate();
  const library = useLibrary().data ?? [];
  const projects = (useProjects().data ?? []).filter((p) => p.role !== 'viewer');
  const hasBoardItems = draft.capsules.length > 0 || draft.topics.length > 0;

  const [sources, setSources] = useState<SourceItem[]>(() => draft.sources.map((s) => ({ ...s, keep: true, reuse: true, editing: false })));
  const [topics, setTopics] = useState<TopicItem[]>(() => draft.topics.map((t) => ({ ...t, keep: true })));
  const [capsules, setCapsules] = useState<CapsuleItem[]>(() => draft.capsules.map((c) => ({ ...c, keep: true })));
  const [where, setWhere] = useState<Where>(defaultTarget.kind === 'project' ? 'project' : hasBoardItems ? 'new-project' : 'library');
  const [projectId, setProjectId] = useState(defaultTarget.kind === 'project' ? defaultTarget.projectId : '');
  const [topicId, setTopicId] = useState(defaultTarget.kind === 'project' ? defaultTarget.topicId : INBOX);
  const [title, setTitle] = useState(draft.title || t('Imported from a conversation'));
  const [markToCheck, setMarkToCheck] = useState(draft.origin === 'conversation');
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState('');

  const useOpenBoard = board && defaultTarget.kind === 'project' && projectId === defaultTarget.projectId;
  const fetched = useBoard(where === 'project' && projectId && !useOpenBoard ? projectId : null);
  const targetTopics = useOpenBoard ? board.topics : fetched.data?.topics ?? null;

  const index = useMemo(() => duplicateIndex(library), [library]);
  const byId = useMemo(() => new Map(library.map((s) => [s.id, s])), [library]);
  // Your own export carries your ids: that matches even a source with no DOI, ISBN or link.
  const dupOf = (s: SourceItem) => byId.get(s.key) ?? findDuplicate(s.fields, index);
  const toBoard = where !== 'library';
  const kept = sources.filter((s) => s.keep);
  const reused = kept.filter((s) => s.reuse && dupOf(s)).length;
  const keptCapsules = toBoard ? capsules.filter((c) => c.keep) : [];
  const keptTopics = toBoard ? topics.filter((t) => t.keep) : [];
  const sourceByKey = new Map(sources.map((s) => [s.key, s]));
  const topicByKey = new Map(topics.map((t) => [t.key, t]));

  const setSource = (key: string, patch: Partial<SourceItem>) => setSources((l) => l.map((s) => (s.key === key ? { ...s, ...patch } : s)));
  const setSourceFields = (key: string, patch: Partial<SourceFields>) => setSources((l) => l.map((s) => (s.key === key ? { ...s, fields: { ...s.fields, ...patch } } : s)));
  const setCapsule = (key: string, patch: Partial<CapsuleItem>) => setCapsules((l) => l.map((c) => (c.key === key ? { ...c, ...patch } : c)));
  const setTopic = (key: string, patch: Partial<TopicItem>) => setTopics((l) => l.map((t) => (t.key === key ? { ...t, ...patch } : t)));

  async function submit() {
    if (where === 'project' && !projectId) { setError(t('Pick a project.')); return; }
    if (where === 'new-project' && !title.trim()) { setError(t('Give the new project a title.')); return; }
    const keptKeys = new Set(kept.map((s) => s.key));
    const keptTopicKeys = new Set(keptTopics.map((t) => t.key));
    const request: ImportRequest = {
      target: where === 'library' ? { kind: 'library' }
        : where === 'project' ? { kind: 'project', projectId, topicId }
          : { kind: 'new-project', title: title.trim() },
      markToCheck,
      sources: kept.map((s) => ({ key: s.key, use: s.reuse ? dupOf(s)?.id ?? null : null, fields: s.fields })),
      topics: keptTopics.map((t) => ({ key: t.key, title: t.title, blurb: t.blurb })),
      capsules: keptCapsules.map((c) => ({
        title: c.title, type: c.type, detail: c.detail, locator: c.locator,
        source: c.source && keptKeys.has(c.source) ? c.source : null,
        topic: c.topic && keptTopicKeys.has(c.topic) ? c.topic : null,
      })),
    };
    if (!request.sources.length && !request.capsules.length && !request.topics.length) { setError(t('Tick at least one item.')); return; }
    setBusy(true);
    setError('');
    try {
      const r = await unwrap(client.POST('/api/import', { body: request }));
      libraryImported();
      const parts = [
        r.sourcesAdded && tn(r.sourcesAdded, '{n} new source', '{n} new sources'),
        r.sourcesReused && tn(r.sourcesReused, '{n} source already in your library', '{n} sources already in your library'),
        r.topicsAdded && tn(r.topicsAdded, '{n} topic', '{n} topics'),
        r.capsulesAdded && tn(r.capsulesAdded, '{n} capsule', '{n} capsules'),
      ].filter(Boolean);
      toast(t('Imported: {list}.', { list: parts.join(', ') }));
      onDone();
      if (r.projectId && where === 'new-project') navigate(`/p/${r.projectId}`);
    } catch (e) {
      setError(errorText(e));
      setBusy(false);
    }
  }

  return (
    <div className="form import">
      <div><Button size="sm" variant="ghost" onClick={onBack}><ArrowLeft size={15} /> {t('Change the text')}</Button></div>
      {draft.origin === 'conversation' && (
        <p className="callout callout--warning">
          {t('A chatbot can invent references from memory. Check each source exists before you rely on it: sources with nothing to find them by are flagged below.')}
        </p>
      )}
      {draft.warnings.length > 0 && (
        <details className="import__warnings">
          <summary>{tn(draft.warnings.length, '{n} note about the file', '{n} notes about the file')}</summary>
          <ul>{draft.warnings.map((w, i) => <li key={i}>{w}</li>)}</ul>
        </details>
      )}

      <fieldset className="choices">
        <legend>{t('Where it goes')}</legend>
        <label className="choice">
          <input type="radio" name="where" checked={where === 'library'} onChange={() => setWhere('library')} />
          <span><strong>{t('My library only')}</strong>{hasBoardItems && <span className="muted">{t('Topics and capsules are left out.')}</span>}</span>
        </label>
        <label className="choice">
          <input type="radio" name="where" checked={where === 'project'} onChange={() => setWhere('project')} disabled={!projects.length} />
          <span>
            <strong>{t('A project I can edit')}</strong>
            {where === 'project' && (
              <span className="row import__target">
                <select className="input" aria-label={t('Project')} value={projectId} onChange={(e) => { setProjectId(e.target.value); setTopicId(INBOX); }}>
                  <option value="" disabled>{t('Pick a project')}</option>
                  {projects.map((p) => <option key={p.id} value={p.id}>{p.title}</option>)}
                </select>
                {projectId && (targetTopics ? (
                  <select className="input" aria-label={t('Topic for capsules without one')} value={topicId} onChange={(e) => setTopicId(e.target.value)}>
                    {targetTopics.map((t) => <option key={t.id} value={t.id}>{t.title}</option>)}
                  </select>
                ) : <Spinner />)}
              </span>
            )}
          </span>
        </label>
        <label className="choice">
          <input type="radio" name="where" checked={where === 'new-project'} onChange={() => setWhere('new-project')} />
          <span>
            <strong>{t('A new project')}</strong>
            {where === 'new-project' && <input className="input" aria-label={t('Title of the new project')} value={title} maxLength={160} onChange={(e) => setTitle(e.target.value)} />}
          </span>
        </label>
      </fieldset>

      <label className="check">
        <input type="checkbox" checked={markToCheck} onChange={(e) => setMarkToCheck(e.target.checked)} />
        {t('Mark everything as “to check”')}
      </label>

      {sources.length > 0 && (
        <section className="import__list">
          <ListHead title={t('Sources')} kept={kept.length} total={sources.length} onAll={(keep) => setSources((l) => l.map((s) => ({ ...s, keep })))} />
          <ul className="import__items">
            {sources.map((s) => {
              const dup = dupOf(s);
              return (
                <li key={s.key} className={s.keep ? '' : 'is-off'}>
                  <input type="checkbox" checked={s.keep} aria-label={t('Import {title}', { title: sourceTitle(s.fields) })} onChange={(e) => setSource(s.key, { keep: e.target.checked })} />
                  <div className="import__item">
                    <SourceLine s={s.fields} />
                    <span className="row import__flags">
                      <span className="source-kind">{t(SOURCE_KINDS.find((k) => k.id === s.fields.kind)?.label ?? '')}</span>
                      {hasNoIdentifier(s.fields) && <span className="tag tag--warning">{t('No link, DOI or ISBN')}</span>}
                      {s.file && <span className="tag" title={t('Files are not inside exports')}>{t('Document not included')}</span>}
                      {dup && (
                        <select className="input input--inline" aria-label={t('Already in your library')} value={s.reuse ? 'use' : 'copy'}
                          onChange={(e) => setSource(s.key, { reuse: e.target.value === 'use' })}>
                          <option value="use">{t('Already in your library: use mine')}</option>
                          <option value="copy">{t('Already in your library: add a copy')}</option>
                        </select>
                      )}
                      <Button size="sm" variant="ghost" onClick={() => setSource(s.key, { editing: !s.editing })}>{s.editing ? t('Done') : t('Fix')}</Button>
                    </span>
                    {s.warnings.map((w, i) => <span key={i} className="field__hint">{w}</span>)}
                    {s.editing && <SourceFix fields={s.fields} onChange={(p) => setSourceFields(s.key, p)} />}
                  </div>
                </li>
              );
            })}
          </ul>
        </section>
      )}

      {toBoard && topics.length > 0 && (
        <section className="import__list">
          <ListHead title={t('Topics')} kept={keptTopics.length} total={topics.length} onAll={(keep) => setTopics((l) => l.map((t) => ({ ...t, keep })))} />
          <ul className="import__items">
            {topics.map((topic) => (
              <li key={topic.key} className={topic.keep ? '' : 'is-off'}>
                <input type="checkbox" checked={topic.keep} aria-label={t('Import the topic {title}', { title: topic.title })} onChange={(e) => setTopic(topic.key, { keep: e.target.checked })} />
                <input className="input" aria-label={t('Topic title')} value={topic.title} maxLength={160} onChange={(e) => setTopic(topic.key, { title: e.target.value })} />
              </li>
            ))}
          </ul>
        </section>
      )}

      {toBoard && capsules.length > 0 && (
        <section className="import__list">
          <ListHead title={t('Capsules')} kept={keptCapsules.length} total={capsules.length} onAll={(keep) => setCapsules((l) => l.map((c) => ({ ...c, keep })))} />
          <ul className="import__items">
            {capsules.map((c) => {
              const src = c.source ? sourceByKey.get(c.source) : null;
              const topic = c.topic ? topicByKey.get(c.topic) : null;
              return (
                <li key={c.key} className={c.keep ? '' : 'is-off'}>
                  <input type="checkbox" checked={c.keep} aria-label={t('Import {title}', { title: c.title })} onChange={(e) => setCapsule(c.key, { keep: e.target.checked })} />
                  <div className="import__item">
                    <div className="row">
                      <input className="input grow" aria-label={t('Capsule title')} value={c.title} maxLength={160} onChange={(e) => setCapsule(c.key, { title: e.target.value })} />
                      <select className="input input--inline" aria-label={t('Kind')} value={c.type} onChange={(e) => setCapsule(c.key, { type: e.target.value as KindId })}>
                        {KINDS.map((k) => <option key={k.id} value={k.id}>{t(k.label)}</option>)}
                      </select>
                    </div>
                    {c.detail && <span className="import__detail">{c.detail}</span>}
                    <span className="field__hint">
                      {src ? fromSource(sourceTitle(src.fields), c.locator, src.keep) : t('No source.')}{' '}
                      {topic && topic.keep ? t('In “{topic}”.', { topic: topic.title }) : t('In the topic picked above.')}
                    </span>
                    {c.warnings.map((w, i) => <span key={i} className="field__hint">{w}</span>)}
                  </div>
                </li>
              );
            })}
          </ul>
        </section>
      )}

      {error && <p className="form-error" role="alert">{error}</p>}
      <div className="row panel__actions import__actions">
        <Button variant="primary" disabled={busy} onClick={submit}>
          {busy ? t('Importing…') : importLabel(kept.length, keptCapsules.length)}
        </Button>
        {reused > 0 && <span className="muted">{t('{n} of them already in your library', { n: reused })}</span>}
      </div>
    </div>
  );
}

/** What an imported capsule cites, as one sentence. */
function fromSource(source: string, locator: string, kept: boolean): string {
  if (kept) return locator ? t('From “{source}”, {locator}.', { source, locator }) : t('From “{source}”.', { source });
  return locator
    ? t('From “{source}”, {locator} (not imported: the capsule will cite nothing).', { source, locator })
    : t('From “{source}” (not imported: the capsule will cite nothing).', { source });
}

/** The import button: what it brings in. */
function importLabel(sources: number, capsules: number): string {
  if (sources && capsules) return t('Import {sources} and {capsules}', { sources: tn(sources, '{n} source', '{n} sources'), capsules: tn(capsules, '{n} capsule', '{n} capsules') });
  if (sources) return tn(sources, 'Import {n} source', 'Import {n} sources');
  if (capsules) return tn(capsules, 'Import {n} capsule', 'Import {n} capsules');
  return t('Import topics');
}

function ListHead({ title, kept, total, onAll }: { title: string; kept: number; total: number; onAll: (keep: boolean) => void }) {
  return (
    <div className="import__head">
      <h3>{title} <span className="chip__n">{t('{kept} of {total}', { kept, total })}</span></h3>
      <Button size="sm" variant="ghost" onClick={() => onAll(kept < total)}>{kept < total ? t('Tick all') : t('Untick all')}</Button>
    </div>
  );
}

/** A year as typed ("-", "-35"...), handed on as a number once it is one. */
function YearInput({ year, onChange }: { year: number | null; onChange: (y: number | null) => void }) {
  const [raw, setRaw] = useState(year == null ? '' : String(year));
  return (
    <input inputMode="numeric" value={raw} maxLength={5}
      onChange={(e) => {
        const v = e.target.value.trim();
        setRaw(e.target.value);
        if (!v) onChange(null); else if (/^-?\d{1,4}$/.test(v)) onChange(Number(v));
      }}
      onBlur={() => setRaw(year == null ? '' : String(year))} />
  );
}

/** The fields a chatbot most often gets wrong, editable in place. */
function SourceFix({ fields: f, onChange }: { fields: SourceFields; onChange: (p: Partial<SourceFields>) => void }) {
  return (
    <div className="import__fix">
      <Field label={t('Title')}><input value={f.title} maxLength={500} onChange={(e) => onChange({ title: e.target.value })} /></Field>
      <Field label={t('Authors')} hint={t('One per line.')}>
        <textarea rows={2} value={f.authors.join('\n')} onChange={(e) => onChange({ authors: e.target.value.split('\n') })}
          onBlur={(e) => onChange({ authors: e.target.value.split('\n').map((a) => a.trim()).filter(Boolean) })} />
      </Field>
      <div className="source-form__grid">
        <Field label={t('Year')}><YearInput year={f.year} onChange={(year) => onChange({ year })} /></Field>
        <Field label={t('Kind')}>
          <select value={f.kind} onChange={(e) => onChange({ kind: e.target.value as SourceKindId, kindUnsure: false })}>
            {SOURCE_KINDS.map((k) => <option key={k.id} value={k.id}>{t(k.label)}</option>)}
          </select>
        </Field>
      </div>
      <Field label={t('Published in')}><input value={f.publishedIn} maxLength={300} onChange={(e) => onChange({ publishedIn: e.target.value })} /></Field>
      <Field label={t('Link')}><input type="url" value={f.url} onChange={(e) => onChange({ url: e.target.value.trim() })} /></Field>
      <div className="source-form__grid">
        <Field label="DOI"><input value={f.doi} maxLength={200} onChange={(e) => onChange({ doi: e.target.value.trim() })} /></Field>
        <Field label="ISBN"><input value={f.isbn} maxLength={40} onChange={(e) => onChange({ isbn: e.target.value.trim() })} /></Field>
      </div>
    </div>
  );
}
