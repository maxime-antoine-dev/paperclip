// The side panel (a full-screen sheet on phones): read a capsule, edit it, or add one.

import { useEffect, useRef, useState, type FormEvent, type ReactNode } from 'react';
import { Link } from 'react-router';
import { ArrowDown, ArrowUp, CalendarDays, ChartColumn, ChevronDown, ImagePlus, MoreHorizontal, Pencil, Trash2, X } from 'lucide-react';
import { KINDS, STATUSES, newId, type Board, type Capsule, type CapsuleFields } from '@paperclip/core/model';
import type { Op } from '@paperclip/core/ops';
import { writingOf } from '@paperclip/core/writing';
import { client, unwrap, formBody, errorText } from '../server/client.ts';
import { imageUrl } from '../lib/sync.ts';
import { capsuleDate, when } from '../lib/format.ts';
import { t } from '../lib/i18n.ts';
import { announce, Button, Field, IconButton, KindBadge, Menu, MenuItem, StatusSwatch, useFocusReturn, useToast, Mark } from '../components/ui.tsx';
import { MOVE_KEYS, moveOnBoard } from './moves.ts';
import { movedText } from './Board.tsx';
import type { LibrarySource } from '@paperclip/core/sources';
import { documentUrl, type AnySource } from '../server/library.ts';
import { DocumentLink, SourceKindTag, SourceLine, isImageFile } from '../library/SourceBits.tsx';
import { SourcePicker } from '../library/SourcePicker.tsx';
import type { Chart } from '@paperclip/core/charts';
import { CitedChart } from '../charts/CitedChart.tsx';
import { GraphMaker } from '../charts/GraphMaker.tsx';
import { isDataSource, type Via } from '../charts/dataset.ts';
import { CapsuleComments } from './Comments.tsx';
import { useCapsuleMarks } from './marks.ts';
import { AiRequest } from './AiRequest.tsx';

export type PanelState = null | { mode: 'view' | 'edit'; id: string } | { mode: 'add'; topic: string };

type Props = {
  state: PanelState;
  board: Board;
  projectId: string;
  share: string | null;
  canEdit: boolean;
  dispatch: (op: Op) => string | null;
  setState: (s: PanelState) => void;
  /** Every source this board can show or cite: your library and the ones the project cites. */
  sources: Map<string, AnySource>;
  library: LibrarySource[];
  signedIn: boolean;
  /** Lot 5: who you are (null signed out) and whether you own the project, for comments. */
  meId: string | null;
  owner: boolean;
};

export function CapsulePanel(props: Props) {
  const { state, board, setState } = props;
  const ref = useRef<HTMLElement>(null);
  const capsule = state && state.mode !== 'add' ? board.capsules.find((c) => c.id === state.id) ?? null : null;
  const missing = state && state.mode !== 'add' && !capsule;
  useFocusReturn(state ? ('id' in state ? state.id : 'add') : null, ref);

  useEffect(() => { if (missing) setState(null); }, [missing, setState]);
  useEffect(() => {
    if (!state) return;
    ref.current?.querySelector<HTMLElement>('[data-autofocus]')?.focus();
    const onKey = (e: KeyboardEvent) => {
      if (e.key !== 'Escape' || document.body.classList.contains('is-dragging')) return;
      if (document.querySelector('dialog[open], .menu__list')) return;
      if (state.mode === 'edit') setState({ mode: 'view', id: state.id });
      else setState(null);
    };
    document.addEventListener('keydown', onKey);
    return () => document.removeEventListener('keydown', onKey);
  }, [state?.mode, state && 'id' in state ? state.id : null]); // eslint-disable-line react-hooks/exhaustive-deps

  if (!state || missing) return null;
  return (
    <>
      <div className="panel-backdrop" onClick={() => setState(null)} aria-hidden="true" />
      <aside className="panel" ref={ref} aria-label={state.mode === 'add' ? t('New capsule') : capsule?.title}>
        {state.mode === 'view' && capsule && <View {...props} c={capsule} />}
        {state.mode !== 'view' && <Form {...props} c={capsule} />}
      </aside>
    </>
  );
}

function View({ c, board, projectId, share, canEdit, dispatch, setState, sources, library, signedIn, meId, owner }: Props & { c: Capsule }) {
  const toast = useToast();
  const { anyAi } = useCapsuleMarks();
  const [confirmDelete, setConfirmDelete] = useState(false);
  const [making, setMaking] = useState(false);
  const cited = c.sourceId ? sources.get(c.sourceId) : undefined;
  const via: Via = library.some((s) => s.id === c.sourceId) ? null : { projectId, share };
  const canChart = !c.chart && canEdit && (c.type === 'figure' || c.type === 'external' || isDataSource(cited));
  const [uploading, setUploading] = useState(false);
  const status = STATUSES.find((s) => s.id === c.status);
  const topic = board.topics.find((t) => t.id === c.topic);
  const img = c.image ? imageUrl(c.image, projectId, share) : null;
  const link = /^https?:\/\//i.test(c.link) ? c.link : null;
  const change = (op: Op) => { const err = dispatch(op); if (err) toast(err); };
  // Up and down its topic, as Alt and the arrow keys do on its card (lot 13).
  const up = moveOnBoard(board, c.id, 'up');
  const down = moveOnBoard(board, c.id, 'down');
  const move = (op: typeof up) => {
    if (!op) return;
    const said = movedText(board, op);
    const err = dispatch(op);
    if (err) toast(err); else announce(said);
  };

  async function upload(file: File) {
    setUploading(true);
    try {
      const ref = await uploadImage(projectId, file);
      change({ op: 'updateCapsule', id: c.id, patch: { image: ref } });
    } catch (e) {
      toast(errorText(e));
    } finally {
      setUploading(false);
    }
  }

  const added = t('{name}, {when}', {
    name: c.origin.kind === 'ai' ? t('{name} (AI)', { name: c.origin.name }) : c.origin.name, when: when(c.createdAt),
  });

  return (
    <>
    <div className="panel__head">
      <KindBadge kind={c.type} label />
      <span className="grow" />
      {canEdit && (
        <Menu label={t('More')} icon={<MoreHorizontal size={18} />}>
          {(close) => (
            <>
              <MenuItem onClick={() => { close(); setState({ mode: 'edit', id: c.id }); }}><Pencil size={16} /> {t('Edit')}</MenuItem>
              <MenuItem disabled={!up} onClick={() => { close(); move(up); }}><ArrowUp size={16} /> {t('Move up')}<kbd className="menu__keys" aria-hidden="true">{MOVE_KEYS.up}</kbd></MenuItem>
              <MenuItem disabled={!down} onClick={() => { close(); move(down); }}><ArrowDown size={16} /> {t('Move down')}<kbd className="menu__keys" aria-hidden="true">{MOVE_KEYS.down}</kbd></MenuItem>
              <MenuItem danger onClick={() => { close(); setConfirmDelete(true); }}><Trash2 size={16} /> {t('Delete')}</MenuItem>
            </>
          )}
        </Menu>
      )}
      <IconButton label={t('Close')} onClick={() => setState(null)}><X size={18} /></IconButton>
    </div>
    <div className="panel__inner">
      <h2 className="panel__title" tabIndex={-1} data-autofocus>{c.title}</h2>
      {confirmDelete && (
        <div className="confirm" role="alert">
          <p>{t('Delete this capsule? It goes to the trash of this project, where it can be restored.')}</p>
          <div className="row">
            <Button size="sm" variant="danger-solid" onClick={() => { setState(null); change({ op: 'deleteCapsule', id: c.id }); toast(t('Moved to the trash.')); }}>{t('Delete')}</Button>
            <Button size="sm" onClick={() => setConfirmDelete(false)}>{t('Cancel')}</Button>
          </div>
        </div>
      )}
      <dl className="facts facts--capsule">
        <dt>{canEdit ? <label htmlFor="v-status">{t('Status')}</label> : t('Status')}</dt>
        <dd>
          {canEdit ? (
            <span className="pick pick--status" title={status ? t(status.help) : undefined}>
              <StatusSwatch status={c.status} />
              <select id="v-status" value={c.status} onChange={(e) => change({ op: 'updateCapsule', id: c.id, patch: { status: e.target.value as Capsule['status'] } })}>
                {STATUSES.map((s) => <option key={s.id} value={s.id}>{t(s.label)}</option>)}
              </select>
              <ChevronDown size={14} aria-hidden="true" />
            </span>
          ) : <span className="pick pick--status"><StatusSwatch status={c.status} /> {status ? t(status.label) : ''}</span>}
        </dd>
        <dt>{canEdit ? <label htmlFor="v-topic">{t('Topic')}</label> : t('Topic')}</dt>
        <dd>
          {canEdit ? (
            <span className="pick">
              <select id="v-topic" value={c.topic} onChange={(e) => change({ op: 'moveCapsule', id: c.id, topic: e.target.value, before: null })}>
                {board.topics.map((t) => <option key={t.id} value={t.id}>{t.title}</option>)}
              </select>
              <ChevronDown size={14} aria-hidden="true" />
            </span>
          ) : (topic?.title ?? t('Unsorted'))}
        </dd>
        {c.date && <><dt>{t('Date')}</dt><dd><span className="date-tag"><CalendarDays size={13} aria-hidden="true" /> {capsuleDate(c.date)}</span></dd></>}
        {c.tags?.length ? <><dt>{t('Tags')}</dt><dd className="panel__tags">{c.tags.map((tag) => <span key={tag} className="tag">#{tag}</span>)}</dd></> : null}
        <dt>{t('Added by')}</dt>
        <dd>{added}{c.optional ? ` · ${t('optional')}` : ''}</dd>
      </dl>

      {anyAi && <AiRequest c={c} canEdit={canEdit} change={change} />}
      {c.check && (
        <div className="callout callout--check">
          <Mark kind="check" bare />
          <p><strong>{t('To check:')} </strong>{c.check}</p>
        </div>
      )}

      <section>
        <h3>{t('Detail')}</h3>
        {c.image && (img ? (
          <figure className="figure"><a href={img} target="_blank" rel="noopener noreferrer"><img src={img} alt={c.title} loading="lazy" /></a></figure>
        ) : (
          <div className="callout">
            <p>{withElement(t('Image {name} was not uploaded.'), 'name', <span className="mono">{c.image}</span>)}</p>
            {canEdit && (
              <label className="btn btn--sm">
                <ImagePlus size={15} /> {uploading ? t('Uploading…') : t('Upload it')}
                <input type="file" accept="image/*" hidden onChange={(e) => e.target.files?.[0] && upload(e.target.files[0])} />
              </label>
            )}
          </div>
        ))}
        {c.detail ? <p className="detail">{c.detail}</p> : <p className="panel__meta">{t('No detail yet.')}</p>}
        {c.connector && <p className="panel__meta">{t('Connector: {text}', { text: c.connector })}</p>}
        {c.caption && <p className="panel__meta">{t('Caption: {text}', { text: c.caption })}</p>}
      </section>

      {c.chart && <CapsuleChart chart={c.chart} source={cited} via={via} canEdit={canEdit} onEdit={() => setMaking(true)} />}
      {canChart && (
        <section>
          <h3>{t('Chart')}</h3>
          <p className="panel__meta">{t('Draw it from a table: a CSV, TSV or JSON file, or a table you paste.')}</p>
          <div className="row"><Button onClick={() => setMaking(true)}><ChartColumn size={15} /> {t('Make a chart')}</Button></div>
        </section>
      )}
      {canEdit && making && (
        <GraphMaker open onClose={() => setMaking(false)} capsule={c} projectId={projectId} share={share} dispatch={dispatch}
          sources={sources} library={library} signedIn={signedIn} language={writingOf(board).language} />
      )}

      {c.sourceId && (
        <CitedSource id={c.sourceId} locator={c.locator ?? ''} sources={sources} mine={library.some((s) => s.id === c.sourceId)}
          via={{ projectId, share }} />
      )}

      {(c.source || c.link || c.ref || c.next) && (
        <section>
          <h3>{c.sourceId ? t('Notes and next step') : t('Sources and next step')}</h3>
          <dl className="facts">
            {c.source && <><dt>{c.sourceId ? t('Source, as text') : t('Source')}</dt><dd>{c.source}</dd></>}
            {c.link && <><dt>{t('Link')}</dt><dd>{link ? <a href={link} target="_blank" rel="noopener noreferrer">{c.link}</a> : c.link}</dd></>}
            {c.ref && <><dt>{t('Reference')}</dt><dd className="mono">{c.ref}</dd></>}
            {c.next && <><dt>{t('Next step')}</dt><dd>{c.next}</dd></>}
          </dl>
        </section>
      )}

      <CapsuleComments projectId={projectId} share={share} capsuleId={c.id} canComment={canEdit && signedIn} meId={meId} owner={owner} />

      {c.history.length > 0 && (
        <section>
          <h3>{t('History')}</h3>
          <ul className="history">
            {[...c.history].reverse().map((e, i) => (
              <li key={i}>
                <time dateTime={e.at}>{when(e.at)}</time>
                <span className="history__who">{e.by.kind === 'ai' ? t('{name} (AI)', { name: e.by.name }) : e.by.name}</span>
                <span>{e.note}</span>
              </li>
            ))}
          </ul>
        </section>
      )}
    </div>
    </>
  );
}

const EMPTY: CapsuleFields = {
  title: '', type: 'idea', status: 'new', detail: '', source: '', link: '', ref: '', image: '', next: '', check: '', optional: false, aiRequest: null,
  sourceId: '', locator: '', tags: [], date: '', caption: '', connector: '',
};

function Form({ c, state, board, projectId, dispatch, setState, sources, library, signedIn }: Props & { c: Capsule | null }) {
  const editing = state?.mode === 'edit' && c;
  const [v, setV] = useState<CapsuleFields>(() => (c ? pick(c) : EMPTY));
  const [topic, setTopic] = useState(state?.mode === 'add' ? state.topic : c?.topic ?? 'inbox');
  const [error, setError] = useState('');
  const [uploading, setUploading] = useState(false);
  // Tags are typed as one line, split on commas when saved (lot 6).
  const [tagsText, setTagsText] = useState(() => (c?.tags ?? []).join(', '));
  const toast = useToast();
  const set = <K extends keyof CapsuleFields>(k: K, value: CapsuleFields[K]) => setV((x) => ({ ...x, [k]: value }));
  const cancel = () => setState(editing ? { mode: 'view', id: c.id } : null);

  async function upload(file: File) {
    setUploading(true);
    try { set('image', await uploadImage(projectId, file)); } catch (e) { setError(errorText(e)); } finally { setUploading(false); }
  }

  function submit(e: FormEvent) {
    e.preventDefault();
    let op: Op;
    let id: string;
    const fields: CapsuleFields = { ...v, tags: tagsText.split(',').map((x) => x.trim().replace(/^#+/, '')).filter(Boolean), date: (v.date ?? '').trim() };
    if (editing) {
      const patch: Partial<CapsuleFields> = {};
      const before = pick(c);
      for (const k of Object.keys(fields) as (keyof CapsuleFields)[]) {
        if (k === 'aiRequest') continue;
        if (JSON.stringify(fields[k]) !== JSON.stringify(before[k])) (patch as Record<string, unknown>)[k] = fields[k];
      }
      id = c.id;
      if (!Object.keys(patch).length) { setState({ mode: 'view', id }); return; }
      op = { op: 'updateCapsule', id, patch };
    } else {
      id = newId('c');
      const { aiRequest: _ai, ...rest } = fields;
      op = { op: 'addCapsule', capsule: { ...rest, id, topic, before: null } };
    }
    const err = dispatch(op);
    if (err) { setError(err); return; }
    toast(editing ? t('Changes saved.') : t('Capsule added.'));
    setState({ mode: 'view', id });
  }

  return (
    <>
    <div className="panel__head">
      <h2 className="panel__heading">{editing ? t('Edit capsule') : t('New capsule')}</h2>
      <IconButton label={t('Cancel')} onClick={cancel}><X size={18} /></IconButton>
    </div>
    <form className="panel__inner form" onSubmit={submit} noValidate>
      <Field label={t('Title')} htmlFor="f-title">
        <input id="f-title" data-autofocus value={v.title} maxLength={160} required onChange={(e) => set('title', e.target.value)}
          placeholder={t('Short and specific, e.g. “Hou Yifan quits the women’s cycle”')} />
      </Field>
      <div className="row">
        <div className="grow"><Field label={t('Kind')} htmlFor="f-type">
          <select id="f-type" value={v.type} onChange={(e) => set('type', e.target.value as CapsuleFields['type'])}>
            {KINDS.map((k) => <option key={k.id} value={k.id}>{t(k.label)}</option>)}
          </select>
        </Field></div>
        <div className="grow"><Field label={t('Status')} htmlFor="f-status">
          <select id="f-status" value={v.status} onChange={(e) => set('status', e.target.value as CapsuleFields['status'])}>
            {STATUSES.map((s) => <option key={s.id} value={s.id}>{t(s.label)}</option>)}
          </select>
        </Field></div>
      </div>
      {!editing && (
        <Field label={t('Topic')} htmlFor="f-topic">
          <select id="f-topic" value={topic} onChange={(e) => setTopic(e.target.value)}>
            {board.topics.map((t) => <option key={t.id} value={t.id}>{t.title}</option>)}
          </select>
        </Field>
      )}
      <div className="row">
        <div className="grow"><Field label={t('Tags')} htmlFor="f-tags" hint={t('Separated by commas. Search them with #tag.')}>
          <input id="f-tags" value={tagsText} onChange={(e) => setTagsText(e.target.value)} placeholder={t('housing, Lyon')} />
        </Field></div>
        <div className="form__date"><Field label={t('Date')} htmlFor="f-date" hint={t('A year, a month or a day.')}>
          <input id="f-date" value={v.date ?? ''} inputMode="numeric" maxLength={10} onChange={(e) => set('date', e.target.value)} placeholder="2019-05-14" />
        </Field></div>
      </div>
      <Field label={t('Detail')} htmlFor="f-detail">
        <textarea id="f-detail" rows={6} value={v.detail} onChange={(e) => set('detail', e.target.value)} placeholder={t('What it is, the key numbers, why it matters here')} />
      </Field>
      <SourcePicker sourceId={v.sourceId ?? ''} locator={v.locator ?? ''} choices={sources} library={library} canAdd={signedIn}
        onChange={(sourceId, locator) => setV((x) => ({ ...x, sourceId, locator }))} />
      <Field label={v.sourceId ? t('Source, as text') : t('Source')} htmlFor="f-source" hint={v.sourceId ? undefined : t('Or write it here, for a source not in a library.')}>
        <input id="f-source" value={v.source} onChange={(e) => set('source', e.target.value)} placeholder={t('Author year, title, or where it comes from')} />
      </Field>
      <Field label={t('Link')} htmlFor="f-link">
        <input id="f-link" type="url" value={v.link} onChange={(e) => set('link', e.target.value)} placeholder="https://…" />
      </Field>
      <Field label={t('Reference')} htmlFor="f-ref" hint={t('A file, table or figure name in your own material.')}>
        <input id="f-ref" value={v.ref} onChange={(e) => set('ref', e.target.value)} />
      </Field>
      <Field label={t('Image')} htmlFor="f-image" hint={t('Upload an image, or paste an https link.')}>
        <div className="row">
          <input id="f-image" className="input grow" value={v.image.startsWith('file:') ? t('Uploaded image') : v.image} readOnly={v.image.startsWith('file:')}
            onChange={(e) => set('image', e.target.value)} placeholder="https://…" />
          <label className="btn">
            <ImagePlus size={16} /> {uploading ? t('Uploading…') : t('Upload')}
            <input type="file" accept="image/png,image/jpeg,image/gif,image/webp,image/avif" hidden onChange={(e) => e.target.files?.[0] && upload(e.target.files[0])} />
          </label>
          {v.image && <Button variant="ghost" onClick={() => set('image', '')}>{t('Remove')}</Button>}
        </div>
      </Field>
      {/* Lot 36: the figure's caption in the piece, and how the capsule follows from the one before. */}
      {(v.image || c?.chart) && (
        <Field label={t('Caption')} htmlFor="f-caption" hint={t('Under the picture or the chart in the piece, in place of the title.')}>
          <input id="f-caption" value={v.caption ?? ''} maxLength={1000} onChange={(e) => set('caption', e.target.value)} />
        </Field>
      )}
      <Field label={t('Connector')} htmlFor="f-connector" hint={t('How it follows from the capsule before it in the piece: a note for you, shown in Write mode, never printed.')}>
        <input id="f-connector" value={v.connector ?? ''} maxLength={1000} onChange={(e) => set('connector', e.target.value)} placeholder={t('e.g. “But the numbers tell another story”')} />
      </Field>
      <Field label={t('Next step')} htmlFor="f-next">
        <textarea id="f-next" rows={2} value={v.next} onChange={(e) => set('next', e.target.value)} />
      </Field>
      <Field label={t('To check')} htmlFor="f-check">
        <textarea id="f-check" rows={2} value={v.check} onChange={(e) => set('check', e.target.value)} placeholder={t('What still needs verifying. Empty it once checked.')} />
      </Field>
      <label className="check"><input type="checkbox" checked={v.optional} onChange={(e) => set('optional', e.target.checked)} /> {t('Optional: may not make the final cut')}</label>
      {error && <p className="form-error" role="alert">{error}</p>}
      <div className="row panel__actions">
        <Button type="submit" variant="primary" disabled={uploading}>{editing ? t('Save changes') : t('Add capsule')}</Button>
        <Button onClick={cancel}>{t('Cancel')}</Button>
      </div>
    </form>
    </>
  );
}

/** The editable fields, with the lot 2 ones that older capsules lack filled in as empty. */
function pick(c: Capsule): CapsuleFields {
  const { title, type, status, detail, source, link, ref, image, next, check, optional, aiRequest } = c;
  return {
    title, type, status, detail, source, link, ref, image, next, check, optional, aiRequest, sourceId: c.sourceId ?? '', locator: c.locator ?? '',
    tags: c.tags ?? [], date: c.date ?? '', caption: c.caption ?? '', connector: c.connector ?? '',
  };
}

/** A capsule's chart, drawn from the source it cites. */
function CapsuleChart({ chart, source, via, canEdit, onEdit }: { chart: Chart; source: AnySource | undefined; via: Via; canEdit: boolean; onEdit: () => void }) {
  return (
    <section>
      <h3>{t('Chart')}</h3>
      <CitedChart chart={chart} source={source} via={via} canEdit={canEdit} />
      {canEdit && <div className="row"><Button size="sm" onClick={onEdit}>{t('Edit the chart')}</Button></div>}
    </section>
  );
}

/** The library source a capsule cites, as the people in the project see it. */
function CitedSource({ id, locator, sources, mine, via }: {
  id: string; locator: string; sources: Map<string, AnySource>; mine: boolean; via: { projectId: string; share: string | null };
}) {
  const s = sources.get(id);
  if (!s) {
    return (
      <section>
        <h3>{t('Source')}</h3>
        <p className="panel__meta">{t('It cites a source that was deleted, or that is still loading.')}</p>
        {locator && <p className="panel__meta">{t('At {locator}.', { locator })}</p>}
      </section>
    );
  }
  const url = s.file ? documentUrl(id, via) : null;
  const owner = 'owner' in s && !mine ? s.owner.name : null;
  return (
    <section>
      <h3>{t('Source')}</h3>
      <div className="cited">
        <SourceKindTag kind={s.kind} />
        <SourceLine s={s} link locator={locator} />
        {s.file && url && isImageFile(s.file) && (
          <figure className="figure"><a href={url} target="_blank" rel="noopener noreferrer"><img src={url} alt={s.title} loading="lazy" /></a></figure>
        )}
        {s.file && url && <DocumentLink file={s.file} url={url} />}
        <span className="panel__meta">
          {mine ? <Link to={`/library?source=${encodeURIComponent(id)}`}>{t('Open in your library')}</Link> : owner ? t('From {name}’s library.', { name: owner }) : null}
        </span>
      </div>
    </section>
  );
}

/** A translated sentence with an element in place of its `{name}` placeholder. */
function withElement(sentence: string, name: string, element: ReactNode): ReactNode {
  const [before, after = ''] = sentence.split(`{${name}}`);
  return <>{before}{element}{after}</>;
}

async function uploadImage(projectId: string, file: File): Promise<string> {
  const form = new FormData();
  form.append('file', file);
  const r = await unwrap(client.POST('/api/projects/{id}/files', { params: { path: { id: projectId } }, body: formBody(form) }));
  return r.ref;
}

