// The side panel (a full-screen sheet on phones): read a capsule, edit it, or add one.

import { useEffect, useRef, useState, type FormEvent } from 'react';
import { Link } from 'react-router';
import { ChartColumn, ImagePlus, X } from 'lucide-react';
import { KINDS, STATUSES, newId, type Board, type Capsule, type CapsuleFields } from '@paperclip/core/model';
import type { Op } from '@paperclip/core/ops';
import { client, unwrap, formBody, errorText } from '../server/client.ts';
import { imageUrl } from '../lib/sync.ts';
import { when } from '../lib/format.ts';
import { Button, Field, IconButton, KindBadge, Spinner, StatusSwatch, useToast } from '../components/ui.tsx';
import type { LibrarySource } from '@paperclip/core/sources';
import { documentUrl, type AnySource } from '../server/library.ts';
import { DocumentLink, SourceKindTag, SourceLine, isImageFile } from '../library/SourceBits.tsx';
import { SourcePicker } from '../library/SourcePicker.tsx';
import type { Chart } from '@paperclip/core/charts';
import { ChartFigure, sourceCaption, sourceLabel } from '../charts/ChartView.tsx';
import { GraphMaker } from '../charts/GraphMaker.tsx';
import { isDataSource, useDocumentBytes, usePrepared, type Via } from '../charts/dataset.ts';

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
};

export function CapsulePanel(props: Props) {
  const { state, board, setState } = props;
  const ref = useRef<HTMLElement>(null);
  const capsule = state && state.mode !== 'add' ? board.capsules.find((c) => c.id === state.id) ?? null : null;
  const missing = state && state.mode !== 'add' && !capsule;

  useEffect(() => { if (missing) setState(null); }, [missing, setState]);
  useEffect(() => {
    if (!state) return;
    ref.current?.querySelector<HTMLElement>('[data-autofocus]')?.focus();
    const onKey = (e: KeyboardEvent) => {
      if (e.key !== 'Escape' || document.body.classList.contains('is-dragging')) return;
      if (document.querySelector('dialog[open]')) return;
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
      <aside className="panel" ref={ref} aria-label={state.mode === 'add' ? 'New capsule' : capsule?.title}>
        {state.mode === 'view' && capsule && <View {...props} c={capsule} />}
        {state.mode !== 'view' && <Form {...props} c={capsule} />}
      </aside>
    </>
  );
}

function View({ c, board, projectId, share, canEdit, dispatch, setState, sources, library, signedIn }: Props & { c: Capsule }) {
  const toast = useToast();
  const [confirmDelete, setConfirmDelete] = useState(false);
  const [making, setMaking] = useState(false);
  const cited = c.sourceId ? sources.get(c.sourceId) : undefined;
  const via: Via = library.some((s) => s.id === c.sourceId) ? null : { projectId, share };
  const canChart = !c.chart && canEdit && (c.type === 'figure' || c.type === 'external' || isDataSource(cited));
  const [uploading, setUploading] = useState(false);
  const kind = KINDS.find((k) => k.id === c.type);
  const status = STATUSES.find((s) => s.id === c.status);
  const topic = board.topics.find((t) => t.id === c.topic);
  const img = c.image ? imageUrl(c.image, projectId, share) : null;
  const link = /^https?:\/\//i.test(c.link) ? c.link : null;
  const change = (op: Op) => { const err = dispatch(op); if (err) toast(err); };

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

  return (
    <div className="panel__inner">
      <div className="panel__top">
        <span className="panel__kind"><KindBadge kind={c.type} /> {kind?.label}</span>
        <IconButton label="Close" onClick={() => setState(null)}><X size={18} /></IconButton>
      </div>
      <h2 className="panel__title" tabIndex={-1} data-autofocus>{c.title}</h2>
      <p className="panel__meta">
        {status?.label} · in “{topic?.title ?? 'Unsorted'}” · added by {c.origin.name}{c.origin.kind === 'ai' ? ' (AI)' : ''}, {when(c.createdAt)}
        {c.optional ? ' · optional' : ''}
      </p>

      {c.aiRequest === 'waiting' && (
        <div className="callout callout--ai">
          <span className="mark mark--ai" />
          <div>
            <p>Waiting for an AI assistant to enhance it. Connecting an assistant comes in a later version.</p>
            {canEdit && <Button size="sm" onClick={() => change({ op: 'updateCapsule', id: c.id, patch: { aiRequest: null } })}>Withdraw the request</Button>}
          </div>
        </div>
      )}
      {c.check && (
        <div className="callout callout--check">
          <span className="mark mark--check">!</span>
          <p><strong>To check: </strong>{c.check}</p>
        </div>
      )}

      <section>
        <h3>Status</h3>
        <div className="seg" role="group" aria-label="Status">
          {STATUSES.map((s) => (
            <button key={s.id} type="button" aria-pressed={c.status === s.id} title={s.help} disabled={!canEdit}
              onClick={() => change({ op: 'updateCapsule', id: c.id, patch: { status: s.id } })}>
              <StatusSwatch status={s.id} /> {s.label}
            </button>
          ))}
        </div>
      </section>

      {canEdit && (
        <section>
          <h3><label htmlFor="v-topic">Topic</label></h3>
          <select id="v-topic" className="input" value={c.topic}
            onChange={(e) => change({ op: 'moveCapsule', id: c.id, topic: e.target.value, before: null })}>
            {board.topics.map((t) => <option key={t.id} value={t.id}>{t.title}</option>)}
          </select>
        </section>
      )}

      <section>
        <h3>Detail</h3>
        {c.image && (img ? (
          <figure className="figure"><a href={img} target="_blank" rel="noopener noreferrer"><img src={img} alt={c.title} loading="lazy" /></a></figure>
        ) : (
          <div className="callout">
            <p>Image <span className="mono">{c.image}</span> was not uploaded.</p>
            {canEdit && (
              <label className="btn btn--sm">
                <ImagePlus size={15} /> {uploading ? 'Uploading…' : 'Upload it'}
                <input type="file" accept="image/*" hidden onChange={(e) => e.target.files?.[0] && upload(e.target.files[0])} />
              </label>
            )}
          </div>
        ))}
        {c.detail ? <p className="detail">{c.detail}</p> : <p className="panel__meta">No detail yet.</p>}
      </section>

      {c.chart && <CapsuleChart chart={c.chart} source={cited} via={via} canEdit={canEdit} onEdit={() => setMaking(true)} />}
      {canChart && (
        <section>
          <h3>Chart</h3>
          <p className="panel__meta">Draw it from a table: a CSV, TSV or JSON file, or a table you paste.</p>
          <div className="row"><Button onClick={() => setMaking(true)}><ChartColumn size={15} /> Make a chart</Button></div>
        </section>
      )}
      {canEdit && making && (
        <GraphMaker open onClose={() => setMaking(false)} capsule={c} projectId={projectId} share={share} dispatch={dispatch}
          sources={sources} library={library} signedIn={signedIn} />
      )}

      {c.sourceId && (
        <CitedSource id={c.sourceId} locator={c.locator ?? ''} sources={sources} mine={library.some((s) => s.id === c.sourceId)}
          via={{ projectId, share }} />
      )}

      {(c.source || c.link || c.ref || c.next) && (
        <section>
          <h3>{c.sourceId ? 'Notes and next step' : 'Sources and next step'}</h3>
          <dl className="facts">
            {c.source && <><dt>{c.sourceId ? 'Source, as text' : 'Source'}</dt><dd>{c.source}</dd></>}
            {c.link && <><dt>Link</dt><dd>{link ? <a href={link} target="_blank" rel="noopener noreferrer">{c.link}</a> : c.link}</dd></>}
            {c.ref && <><dt>Reference</dt><dd className="mono">{c.ref}</dd></>}
            {c.next && <><dt>Next step</dt><dd>{c.next}</dd></>}
          </dl>
        </section>
      )}

      {canEdit && (
        <section>
          <div className="row">
            <Button onClick={() => setState({ mode: 'edit', id: c.id })}>Edit</Button>
            <Button variant="danger" onClick={() => setConfirmDelete(true)}>Delete</Button>
          </div>
          {confirmDelete && (
            <div className="confirm">
              <p>Delete this capsule? It goes to the trash of this project, where it can be restored.</p>
              <div className="row">
                <Button size="sm" variant="danger-solid" onClick={() => { setState(null); change({ op: 'deleteCapsule', id: c.id }); toast('Moved to the trash.'); }}>Delete</Button>
                <Button size="sm" onClick={() => setConfirmDelete(false)}>Cancel</Button>
              </div>
            </div>
          )}
        </section>
      )}

      {c.history.length > 0 && (
        <section>
          <h3>History</h3>
          <ul className="history">
            {[...c.history].reverse().map((e, i) => (
              <li key={i}>
                <time dateTime={e.at}>{when(e.at)}</time>
                <span className="history__who">{e.by.name}{e.by.kind === 'ai' ? ' (AI)' : ''}</span>
                <span>{e.note}</span>
              </li>
            ))}
          </ul>
        </section>
      )}
    </div>
  );
}

const EMPTY: CapsuleFields = {
  title: '', type: 'idea', status: 'new', detail: '', source: '', link: '', ref: '', image: '', next: '', check: '', optional: false, aiRequest: null,
  sourceId: '', locator: '',
};

function Form({ c, state, board, projectId, dispatch, setState, sources, library, signedIn }: Props & { c: Capsule | null }) {
  const editing = state?.mode === 'edit' && c;
  const [v, setV] = useState<CapsuleFields>(() => (c ? pick(c) : EMPTY));
  const [topic, setTopic] = useState(state?.mode === 'add' ? state.topic : c?.topic ?? 'inbox');
  const [error, setError] = useState('');
  const [uploading, setUploading] = useState(false);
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
    if (editing) {
      const patch: Partial<CapsuleFields> = {};
      const before = pick(c);
      for (const k of Object.keys(v) as (keyof CapsuleFields)[]) {
        if (k === 'aiRequest') continue;
        if (JSON.stringify(v[k]) !== JSON.stringify(before[k])) (patch as Record<string, unknown>)[k] = v[k];
      }
      id = c.id;
      if (!Object.keys(patch).length) { setState({ mode: 'view', id }); return; }
      op = { op: 'updateCapsule', id, patch };
    } else {
      id = newId('c');
      const { aiRequest: _ai, ...fields } = v;
      op = { op: 'addCapsule', capsule: { ...fields, id, topic, before: null } };
    }
    const err = dispatch(op);
    if (err) { setError(err); return; }
    toast(editing ? 'Changes saved.' : 'Capsule added.');
    setState({ mode: 'view', id });
  }

  return (
    <form className="panel__inner form" onSubmit={submit} noValidate>
      <div className="panel__top">
        <span className="panel__kind">{editing ? 'Edit capsule' : 'New capsule'}</span>
        <IconButton label="Cancel" onClick={cancel}><X size={18} /></IconButton>
      </div>
      <Field label="Title" htmlFor="f-title">
        <input id="f-title" data-autofocus value={v.title} maxLength={160} required onChange={(e) => set('title', e.target.value)}
          placeholder="Short and specific, e.g. “Hou Yifan quits the women’s cycle”" />
      </Field>
      <div className="row">
        <div className="grow"><Field label="Kind" htmlFor="f-type">
          <select id="f-type" value={v.type} onChange={(e) => set('type', e.target.value as CapsuleFields['type'])}>
            {KINDS.map((k) => <option key={k.id} value={k.id}>{k.label}</option>)}
          </select>
        </Field></div>
        <div className="grow"><Field label="Status" htmlFor="f-status">
          <select id="f-status" value={v.status} onChange={(e) => set('status', e.target.value as CapsuleFields['status'])}>
            {STATUSES.map((s) => <option key={s.id} value={s.id}>{s.label}</option>)}
          </select>
        </Field></div>
      </div>
      {!editing && (
        <Field label="Topic" htmlFor="f-topic">
          <select id="f-topic" value={topic} onChange={(e) => setTopic(e.target.value)}>
            {board.topics.map((t) => <option key={t.id} value={t.id}>{t.title}</option>)}
          </select>
        </Field>
      )}
      <Field label="Detail" htmlFor="f-detail">
        <textarea id="f-detail" rows={6} value={v.detail} onChange={(e) => set('detail', e.target.value)} placeholder="What it is, the key numbers, why it matters here" />
      </Field>
      <SourcePicker sourceId={v.sourceId ?? ''} locator={v.locator ?? ''} choices={sources} library={library} canAdd={signedIn}
        onChange={(sourceId, locator) => setV((x) => ({ ...x, sourceId, locator }))} />
      <Field label={v.sourceId ? 'Source, as text' : 'Source'} htmlFor="f-source" hint={v.sourceId ? undefined : 'Or write it here, for a source not in a library.'}>
        <input id="f-source" value={v.source} onChange={(e) => set('source', e.target.value)} placeholder="Author year, title, or where it comes from" />
      </Field>
      <Field label="Link" htmlFor="f-link">
        <input id="f-link" type="url" value={v.link} onChange={(e) => set('link', e.target.value)} placeholder="https://…" />
      </Field>
      <Field label="Reference" htmlFor="f-ref" hint="A file, table or figure name in your own material.">
        <input id="f-ref" value={v.ref} onChange={(e) => set('ref', e.target.value)} />
      </Field>
      <Field label="Image" htmlFor="f-image" hint="Upload an image, or paste an https link.">
        <div className="row">
          <input id="f-image" className="input grow" value={v.image.startsWith('file:') ? 'Uploaded image' : v.image} readOnly={v.image.startsWith('file:')}
            onChange={(e) => set('image', e.target.value)} placeholder="https://…" />
          <label className="btn">
            <ImagePlus size={16} /> {uploading ? 'Uploading…' : 'Upload'}
            <input type="file" accept="image/png,image/jpeg,image/gif,image/webp,image/avif" hidden onChange={(e) => e.target.files?.[0] && upload(e.target.files[0])} />
          </label>
          {v.image && <Button variant="ghost" onClick={() => set('image', '')}>Remove</Button>}
        </div>
      </Field>
      <Field label="Next step" htmlFor="f-next">
        <textarea id="f-next" rows={2} value={v.next} onChange={(e) => set('next', e.target.value)} />
      </Field>
      <Field label="To check" htmlFor="f-check">
        <textarea id="f-check" rows={2} value={v.check} onChange={(e) => set('check', e.target.value)} placeholder="What still needs verifying. Empty it once checked." />
      </Field>
      <label className="check"><input type="checkbox" checked={v.optional} onChange={(e) => set('optional', e.target.checked)} /> Optional: may not make the final cut</label>
      {error && <p className="form-error" role="alert">{error}</p>}
      <div className="row panel__actions">
        <Button type="submit" variant="primary" disabled={uploading}>{editing ? 'Save changes' : 'Add capsule'}</Button>
        <Button onClick={cancel}>Cancel</Button>
      </div>
    </form>
  );
}

/** The editable fields, with the lot 2 ones that older capsules lack filled in as empty. */
function pick(c: Capsule): CapsuleFields {
  const { title, type, status, detail, source, link, ref, image, next, check, optional, aiRequest } = c;
  return { title, type, status, detail, source, link, ref, image, next, check, optional, aiRequest, sourceId: c.sourceId ?? '', locator: c.locator ?? '' };
}

/** A capsule's chart, drawn from the source it cites. */
function CapsuleChart({ chart, source, via, canEdit, onEdit }: { chart: Chart; source: AnySource | undefined; via: Via; canEdit: boolean; onEdit: () => void }) {
  const bytes = useDocumentBytes(isDataSource(source) ? source : null, via);
  const prepared = usePrepared(bytes.data, source?.file, chart.read, chart.steps);
  let body;
  if (!source) body = <p className="panel__meta">Its data is a source that was deleted, or that is still loading.</p>;
  else if (!isDataSource(source)) body = <p className="panel__meta">It reads the source the capsule cites, which is not a table.{canEdit ? ' Edit the chart to pick its data.' : ''}</p>;
  else if (bytes.isError) body = <p className="form-error" role="alert">{errorText(bytes.error)}</p>;
  else if (!prepared) body = <p className="panel__meta"><Spinner label="Loading the data" /></p>;
  else if (!prepared.ok) body = <p className="form-error" role="alert">{prepared.error}</p>;
  else {
    body = (
      <ChartFigure chart={chart} table={prepared.table} caption={sourceCaption(chart, sourceLabel(source))}
        notes={prepared.problems.map((p) => `Step ${p.step + 1} was skipped: ${p.message}`)} />
    );
  }
  return (
    <section>
      <h3>Chart</h3>
      {body}
      {canEdit && <div className="row"><Button size="sm" onClick={onEdit}>Edit the chart</Button></div>}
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
        <h3>Source</h3>
        <p className="panel__meta">It cites a source that was deleted, or that is still loading.</p>
        {locator && <p className="panel__meta">At {locator}.</p>}
      </section>
    );
  }
  const url = s.file ? documentUrl(id, via) : null;
  const owner = 'owner' in s && !mine ? s.owner.name : null;
  return (
    <section>
      <h3>Source</h3>
      <div className="cited">
        <SourceKindTag kind={s.kind} />
        <SourceLine s={s} link locator={locator} />
        {s.file && url && isImageFile(s.file) && (
          <figure className="figure"><a href={url} target="_blank" rel="noopener noreferrer"><img src={url} alt={s.title} loading="lazy" /></a></figure>
        )}
        {s.file && url && <DocumentLink file={s.file} url={url} />}
        <span className="panel__meta">
          {mine ? <Link to={`/library?source=${encodeURIComponent(id)}`}>Open in your library</Link> : owner ? `From ${owner}’s library.` : null}
        </span>
      </div>
    </section>
  );
}

async function uploadImage(projectId: string, file: File): Promise<string> {
  const form = new FormData();
  form.append('file', file);
  const r = await unwrap(client.POST('/api/projects/{id}/files', { params: { path: { id: projectId } }, body: formBody(form) }));
  return r.ref;
}

