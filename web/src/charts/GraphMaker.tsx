// The graph maker (lot 8): pick or bring the data, check how it was read, shape it with
// steps, choose a kind of chart and what goes where, then the look. The preview redraws
// as you go. Your AI can suggest charts or change one as asked; it sees a summary of the
// data, never the file. Saving puts the chart on the capsule, citing the data.

import { useEffect, useMemo, useRef, useState, type ReactNode } from 'react';
import { Link } from 'react-router';
import { Sparkles, Upload } from 'lucide-react';
import {
  CHART_KINDS, CHART_LANGS, chartProblems, cleanChart, colorTargets, colorWarnings, emptyChart, kindFits, renameColumn, roleTypes, rolesOf, sourceCaption,
  sourceLabel, suggestRoles,
  type Chart, type ChartKind, type ChartLang,
} from '@paperclip/core/charts';
import { cleanName, dataFormatOf, summarizeTable, type Column, type ReadResult, type ReadSettings, type Table } from '@paperclip/core/data';
import { sourceTitle, type LibrarySource } from '@paperclip/core/sources';
import { runSteps, type Step, type StepProblem } from '@paperclip/core/steps';
import type { Capsule } from '@paperclip/core/model';
import type { Op } from '@paperclip/core/ops';
import { Button, Dialog, Field, Spinner, useToast } from '../components/ui.tsx';
import { t } from '../lib/i18n.ts';
import { SourceLine } from '../library/SourceBits.tsx';
import { chartAi, useAiSettings, type ChartIdea } from '../server/ai.ts';
import { errorText } from '../server/client.ts';
import { addDocument, type AnySource } from '../server/library.ts';
import { ChartFigure } from './ChartView.tsx';
import { ColumnChecks, StepsEditor } from './StepsEditor.tsx';
import { isDataSource, readFile, useDocumentBytes, type Via } from './dataset.ts';
import { useChartTheme } from './use-chart-theme.ts';

type Props = {
  open: boolean;
  onClose: () => void;
  capsule: Capsule;
  /** The piece's language (lot 6): a new chart writes its numbers and dates in it. */
  language?: ChartLang;
  projectId: string;
  share: string | null;
  dispatch: (op: Op) => string | null;
  sources: Map<string, AnySource>;
  library: LibrarySource[];
  /** Signed in: can bring new data to the library and ask an AI. */
  signedIn: boolean;
};

export function GraphMaker(props: Props) {
  return (
    <Dialog open={props.open} onClose={props.onClose} title={props.capsule.chart ? t('Edit the chart') : t('Make a chart')} full>
      <Maker {...props} />
    </Dialog>
  );
}

const DATA_ACCEPT = '.csv,.tsv,.tab,.json,text/csv,text/tab-separated-values,application/json';

function startingChart(c: Capsule, language: ChartLang | undefined): Chart {
  if (c.chart) return c.chart;
  return { ...emptyChart('bar'), lang: CHART_LANGS.some((l) => l.id === language) ? language! : 'en', title: c.title.slice(0, 200) };
}

function Maker({ onClose, capsule, projectId, share, dispatch, sources, library, signedIn, language }: Props) {
  const toast = useToast();
  const theme = useChartTheme();
  const [sourceId, setSourceId] = useState(() => {
    const cited = capsule.sourceId ? sources.get(capsule.sourceId) : undefined;
    return capsule.chart || isDataSource(cited) ? capsule.sourceId ?? '' : '';
  });
  const [draft, setDraft] = useState<Chart>(() => startingChart(capsule, language));
  // An AI's chart shown in the preview before it is used: the before and after.
  const [trying, setTrying] = useState<Chart | null>(null);
  const [error, setError] = useState('');
  const set = (patch: Partial<Chart>) => setDraft((d) => ({ ...d, ...patch }));

  const source = sourceId ? sources.get(sourceId) : undefined;
  const via: Via = library.some((s) => s.id === sourceId) ? null : { projectId, share };
  const bytes = useDocumentBytes(isDataSource(source) ? source : null, via);
  const read = useMemo(() => (bytes.data && source?.file ? readFile(bytes.data, source.file, draft.read) : null), [bytes.data, source?.file, draft.read]);

  // The table before each step, and after the last one.
  const stepsKey = JSON.stringify(draft.steps);
  const stages = useMemo(() => {
    if (!read?.ok) return null;
    const before: Column[][] = [];
    const problems: StepProblem[] = [];
    let table = read.read.table;
    const opts = { decimal: read.read.used.decimal, dates: read.read.used.dates };
    draft.steps.forEach((step, k) => {
      before.push(table.columns);
      const r = runSteps(table, [step], opts);
      table = r.table;
      problems.push(...r.problems.map((p) => ({ ...p, step: k })));
    });
    return { before, problems, table };
  }, [read, stepsKey]); // eslint-disable-line react-hooks/exhaustive-deps
  const table = stages?.table ?? null;

  // Roles are guessed once the data is first read, unless the chart already has some.
  const guessed = useRef(Boolean(capsule.chart));
  useEffect(() => {
    if (guessed.current || !table) return;
    guessed.current = true;
    setDraft((d) => (d.x || d.y.length ? d : suggestRoles(d, table)));
  }, [table]);

  // A step that removes a column the chart uses (wide to long, a group) guesses its roles again.
  useEffect(() => {
    if (!table) return;
    const names = new Set(table.columns.map((c) => c.name));
    setDraft((d) => ([d.x, ...d.y, d.series, d.size, d.label].some((n) => n && !names.has(n)) ? suggestRoles(d, table) : d));
  }, [table]);

  function pickData(id: string) {
    setSourceId(id);
    setTrying(null);
    guessed.current = false;
    setDraft((d) => ({ ...d, read: {}, steps: [], x: '', y: [], series: '', size: '', label: '', extra: [], colors: {}, highlight: '' }));
  }

  /**
   * New steps. A rename edited in place takes the chart's roles to the new name, so they are
   * not guessed again at each key typed; a rename removed gives them the old name back.
   */
  function setSteps(steps: Step[]) {
    setDraft((d) => {
      const old = d.steps;
      const made = (s: Step & { do: 'rename' }) => cleanName(s.to) || s.from;
      let next: Chart = { ...d, steps };
      const changed = steps.map((_, i) => i).filter((i) => steps[i] !== old[i]);
      if (steps.length === old.length && changed.length === 1) {
        const s = steps[changed[0]];
        const o = old[changed[0]];
        if (s.do === 'rename' && o.do === 'rename') next = renameColumn(renameColumn(next, made(o), o.from), s.from, made(s));
      } else if (steps.length === old.length - 1) {
        const o = old[old.findIndex((x, i) => x !== steps[i])];
        if (o?.do === 'rename') next = renameColumn(next, made(o), o.from);
      }
      return next;
    });
  }

  function setKind(kind: ChartKind) {
    setDraft((d) => (table ? suggestRoles({ ...d, kind }, table) : { ...d, kind }));
  }

  function save() {
    if (!sourceId) { setError(t('Pick the data first.')); return; }
    let chart: Chart;
    try {
      chart = cleanChart(draft);
    } catch (e) {
      setError(errorText(e));
      return;
    }
    const cites = capsule.sourceId === sourceId ? {} : { sourceId, locator: '' };
    const err = dispatch({ op: 'updateCapsule', id: capsule.id, patch: { chart, ...cites } });
    if (err) { setError(err); return; }
    toast(t('Chart saved.'));
    onClose();
  }

  function remove() {
    const err = dispatch({ op: 'updateCapsule', id: capsule.id, patch: { chart: null } });
    if (err) { setError(err); return; }
    toast(t('Chart removed. The capsule still cites its data.'));
    onClose();
  }

  const notes = read?.ok ? read.read.notes : [];
  const stepNotes = (stages?.problems ?? []).map((p) => t('Step {n} was skipped: {problem}', { n: p.step + 1, problem: p.message }));

  return (
    <div className="maker">
      <div className="maker__settings">
        <Section title={t('Data')} open>
          {source ? (
            <>
              <div className="maker__source">
                <SourceLine s={source} />
                <Button size="sm" onClick={() => pickData('')}>{t('Other data')}</Button>
              </div>
              {capsule.sourceId && capsule.sourceId !== sourceId && (
                <p className="field__hint">{t('The capsule cites “{title}” now. Saving makes it cite this data instead.', { title: sourceTitle(sources.get(capsule.sourceId) ?? { title: t('another source'), url: '' }) })}</p>
              )}
              {bytes.isPending && <p className="panel__meta"><Spinner /> {t('Reading the file…')}</p>}
              {bytes.isError && <p className="form-error" role="alert">{errorText(bytes.error)}</p>}
              {read && !read.ok && <p className="form-error" role="alert">{read.error}</p>}
              {read?.ok && source.file && (
                <ReadSettingsFields format={dataFormatOf(source.file.mime, source.file.name) ?? 'csv'} settings={draft.read} used={read.read.used} lists={read.read.lists}
                  rows={read.read.table.rows.length} columns={read.read.table.columns.length} onChange={(r) => set({ read: r })} />
              )}
              {notes.length > 0 && <ul className="chart__notes">{notes.map((n, i) => <li key={i}>{n}</li>)}</ul>}
            </>
          ) : (
            <PickData sources={sources} library={library} canAdd={signedIn} onPicked={pickData} />
          )}
        </Section>

        {read?.ok && stages && table && (
          <>
            <Section title={draft.steps.length ? t('Steps ({n})', { n: draft.steps.length }) : t('Steps')}>
              <StepsEditor steps={draft.steps} before={stages.before} start={read.read.table.columns} end={table.columns} problems={stages.problems} onChange={setSteps} />
            </Section>
            <Section title={t('Chart')} open>
              <KindPicker draft={draft} table={table} onKind={setKind} />
              <RoleFields draft={draft} columns={table.columns} set={set} />
            </Section>
            <Section title={t('Look')}>
              <LookFields draft={draft} set={set} />
            </Section>
            {draft.kind !== 'table' && draft.kind !== 'number' && (
              <Section title={t('Colours')}>
                <ColourFields draft={draft} table={table} set={set} palette={theme.palette} surface={theme.surface} />
              </Section>
            )}
            {signedIn && <Section title={t('Ask your AI')}>
              <AiHelp draft={draft} read={read.read} trying={trying} onTry={setTrying} onUse={(c) => { setDraft(c); setTrying(null); }} />
            </Section>}
          </>
        )}
      </div>

      <div className="maker__preview" aria-label={t('Preview')}>
        {trying && read?.ok && (
          <div className="callout callout--ai maker__trying">
            <span className="mark mark--ai" />
            <div>
              <p>{t('This is your AI’s chart. Yours is kept until you use this one.')}</p>
              <div className="row">
                <Button size="sm" variant="primary" onClick={() => { setDraft(trying); setTrying(null); }}>{t('Use this')}</Button>
                <Button size="sm" onClick={() => setTrying(null)}>{t('Back to mine')}</Button>
              </div>
            </div>
          </div>
        )}
        {trying && read?.ok ? (
          <TryingFigure chart={trying} read={read.read} caption={sourceCaption(trying, sourceLabel(source))} />
        ) : table ? (
          <ChartFigure chart={draft} table={table} notes={stepNotes} caption={sourceCaption(draft, sourceLabel(source))} downloads={false} />
        ) : (
          <p className="panel__meta maker__empty">{source ? t('The preview shows once the file is read.') : t('Pick the data to see a preview.')}</p>
        )}
        {error && <p className="form-error" role="alert">{error}</p>}
        <div className="row maker__actions">
          <Button variant="primary" onClick={save} disabled={!sourceId}>{t('Save the chart')}</Button>
          <Button onClick={onClose}>{t('Cancel')}</Button>
          {capsule.chart && <Button variant="danger" onClick={remove}>{t('Remove the chart')}</Button>}
        </div>
      </div>
    </div>
  );
}

/** A chart that is not the draft (an AI's), drawn from the file with its own steps. */
function TryingFigure({ chart, read, caption }: { chart: Chart; read: ReadResult; caption: string }) {
  const table = useMemo(() => runSteps(read.table, chart.steps, { decimal: read.used.decimal, dates: read.used.dates }).table, [read, chart.steps]);
  return <ChartFigure chart={chart} table={table} caption={caption} downloads={false} />;
}

function Section({ title, open, children }: { title: string; open?: boolean; children: ReactNode }) {
  return (
    <details className="maker__section" open={open}>
      <summary>{title}</summary>
      <div className="maker__section-body">{children}</div>
    </details>
  );
}

// ---- Data -------------------------------------------------------------------------------------

function PickData({ sources, library, canAdd, onPicked }: { sources: Map<string, AnySource>; library: LibrarySource[]; canAdd: boolean; onPicked: (id: string) => void }) {
  const toast = useToast();
  const [busy, setBusy] = useState(false);
  const [paste, setPaste] = useState('');
  const [name, setName] = useState('');
  const choices = useMemo(() => {
    const all = new Map<string, AnySource>();
    for (const s of library) if (isDataSource(s)) all.set(s.id, s);
    for (const s of sources.values()) if (isDataSource(s) && !all.has(s.id)) all.set(s.id, s);
    return [...all.values()].sort((a, b) => (a.updatedAt < b.updatedAt ? 1 : -1)).slice(0, 40);
  }, [sources, library]);

  async function add(file: File, title?: string) {
    setBusy(true);
    try {
      const { source } = await addDocument(file, { kind: 'statistics', ...(title ? { title } : {}) }, { reuse: true });
      onPicked(source.id);
    } catch (e) {
      toast(errorText(e));
    } finally {
      setBusy(false);
    }
  }

  return (
    <div className="maker__pick">
      {choices.length > 0 && (
        <div>
          <p className="field__hint">{t('Data in your library and on this board')}</p>
          <ul className="maker__choices">
            {choices.map((s) => (
              <li key={s.id}><button type="button" className="maker__choice" onClick={() => onPicked(s.id)}><SourceLine s={s} /><small>{s.file?.name}</small></button></li>
            ))}
          </ul>
        </div>
      )}
      {!canAdd && !choices.length && <p className="panel__meta">{t('There is no data on this board yet. Sign in to bring a file.')}</p>}
      {canAdd && <>
      <label className="btn">
        <Upload size={16} /> {busy ? t('Adding…') : t('Upload a CSV, TSV or JSON file')}
        <input type="file" accept={DATA_ACCEPT} hidden disabled={busy} onChange={(e) => { const f = e.target.files?.[0]; e.target.value = ''; if (f) void add(f); }} />
      </label>
      <Field label={t('Or paste a table')} htmlFor="m-paste" hint={t('From a spreadsheet or a web page: the first row names the columns. It is kept in your library as a CSV source.')}>
        <textarea id="m-paste" rows={5} className="mono" value={paste} onChange={(e) => setPaste(e.target.value)} placeholder={t('Country\tGDP\nFrance\t2.9')} />
      </Field>
      {paste.trim() && (
        <div className="row">
          <input className="input grow" aria-label={t('Name of the table')} placeholder={t('Name of the table')} value={name} maxLength={160} onChange={(e) => setName(e.target.value)} />
          <Button disabled={busy} onClick={() => void add(new File([paste], `${(name || 'table').replace(/[^\w.-]+/g, '-').slice(0, 60)}.csv`, { type: 'text/csv' }), name || 'Pasted table')}>{t('Use this table')}</Button>
        </div>
      )}
      </>}
    </div>
  );
}

const DELIMITERS: { id: NonNullable<ReadSettings['delimiter']>; label: string }[] = [
  { id: ',', label: t('commas') }, { id: ';', label: t('semicolons') }, { id: '\t', label: t('tabs') }, { id: '|', label: t('bars (|)') },
];

function ReadSettingsFields({ format, settings, used, lists, rows, columns, onChange }: {
  format: 'csv' | 'json'; settings: ReadSettings; used: { delimiter: string; decimal: string; header: boolean; dates: string; encoding: string; path: string };
  lists: string[]; rows: number; columns: number; onChange: (r: ReadSettings) => void;
}) {
  const put = <K extends keyof ReadSettings>(k: K, v: ReadSettings[K] | undefined) => {
    const next = { ...settings };
    if (v === undefined) delete next[k];
    else next[k] = v;
    onChange(next);
  };
  const guess = (label: string) => t('Guess ({choice})', { choice: label });
  return (
    <div className="maker__read">
      <p className="field__hint">{t('{rows} rows, {columns} columns. Change what was read wrong:', { rows, columns })}</p>
      <div className="maker__grid">
        {format === 'csv' ? (
          <>
            <Field label={t('Columns separated by')} htmlFor="r-delim">
              <select id="r-delim" value={settings.delimiter ?? ''} onChange={(e) => put('delimiter', (e.target.value || undefined) as ReadSettings['delimiter'])}>
                <option value="">{guess(DELIMITERS.find((d) => d.id === used.delimiter)?.label ?? used.delimiter)}</option>
                {DELIMITERS.map((d) => <option key={d.label} value={d.id}>{d.label}</option>)}
              </select>
            </Field>
            <Field label={t('First row')} htmlFor="r-header">
              <select id="r-header" value={settings.header === undefined ? '' : String(settings.header)} onChange={(e) => put('header', e.target.value === '' ? undefined : e.target.value === 'true')}>
                <option value="">{guess(used.header ? t('names the columns') : t('is data'))}</option>
                <option value="true">{t('names the columns')}</option>
                <option value="false">{t('is data')}</option>
              </select>
            </Field>
            <Field label={t('Encoding')} htmlFor="r-enc">
              <select id="r-enc" value={settings.encoding ?? ''} onChange={(e) => put('encoding', (e.target.value || undefined) as ReadSettings['encoding'])}>
                <option value="">{guess(used.encoding === 'utf-8' ? 'UTF-8' : 'Windows-1252')}</option>
                <option value="utf-8">UTF-8</option>
                <option value="windows-1252">{t('Windows-1252 (older Excel)')}</option>
              </select>
            </Field>
          </>
        ) : lists.length > 1 && (
          <Field label={t('The list to read')} htmlFor="r-path">
            <select id="r-path" value={settings.path ?? used.path} onChange={(e) => put('path', e.target.value)}>
              {lists.map((l) => <option key={l} value={l}>{l || t('(the whole file)')}</option>)}
            </select>
          </Field>
        )}
        <Field label={t('Decimal mark')} htmlFor="r-dec">
          <select id="r-dec" value={settings.decimal ?? ''} onChange={(e) => put('decimal', (e.target.value || undefined) as ReadSettings['decimal'])}>
            <option value="">{guess(used.decimal === ',' ? t('comma: 1,5') : t('point: 1.5'))}</option>
            <option value=".">{t('point: 1.5')}</option>
            <option value=",">{t('comma: 1,5')}</option>
          </select>
        </Field>
        <Field label={t('Dates')} htmlFor="r-dates">
          <select id="r-dates" value={settings.dates ?? ''} onChange={(e) => put('dates', (e.target.value || undefined) as ReadSettings['dates'])}>
            <option value="">{guess(used.dates === 'mdy' ? t('month first') : t('day first'))}</option>
            <option value="dmy">{t('day first: 31/12/2026')}</option>
            <option value="mdy">{t('month first: 12/31/2026')}</option>
          </select>
        </Field>
      </div>
    </div>
  );
}

// ---- Chart ------------------------------------------------------------------------------------

function KindPicker({ draft, table, onKind }: { draft: Chart; table: Table; onKind: (k: ChartKind) => void }) {
  return (
    <div className="maker__kinds" role="group" aria-label={t('Kind of chart')}>
      {CHART_KINDS.map((k) => {
        const fit = kindFits(k.id, table);
        return (
          <button key={k.id} type="button" className="maker__kind" aria-pressed={draft.kind === k.id} data-fits={fit.ok ? 'yes' : 'no'} onClick={() => onKind(k.id)}>
            <strong>{t(k.label)}</strong>
            <small>{fit.ok ? t(k.good) : fit.reason}</small>
          </button>
        );
      })}
    </div>
  );
}

type Role = 'x' | 'y' | 'series' | 'size' | 'label';

function RoleFields({ draft, columns, set }: { draft: Chart; columns: Column[]; set: (p: Partial<Chart>) => void }) {
  const fitting = (role: Role) => columns.filter((c) => roleTypes(draft.kind, role).includes(c.type));
  const k = draft.kind;
  const cartesian = k === 'line' || k === 'area' || k === 'bar';
  return (
    <div className="maker__roles">
      {rolesOf(k).map((r) => {
        if (r.role === 'extra') {
          return <Field key={r.role} label={t(r.label)}><ColumnChecks label={t(r.label)} value={draft.extra} cols={columns} onChange={(extra) => set({ extra })} /></Field>;
        }
        if (r.role === 'y' && r.many) {
          return <Field key={r.role} label={t(r.label)}><ColumnChecks label={t(r.label)} value={draft.y} cols={fitting('y')} onChange={(y) => set({ y })} /></Field>;
        }
        const value = r.role === 'y' ? draft.y[0] ?? '' : draft[r.role];
        const cols = fitting(r.role);
        return (
          <Field key={r.role} label={t(r.label)} htmlFor={`role-${r.role}`}>
            <select id={`role-${r.role}`} value={value}
              onChange={(e) => set(r.role === 'y' ? { y: e.target.value ? [e.target.value] : [] } : { [r.role]: e.target.value } as Partial<Chart>)}>
              <option value="">{r.required ? t('Pick a column') : t('None')}</option>
              {value && !cols.some((c) => c.name === value) && <option value={value}>{t('{name} (does not fit)', { name: value })}</option>}
              {cols.map((c) => <option key={c.name} value={c.name}>{c.name}</option>)}
            </select>
          </Field>
        );
      })}
      <div className="maker__grid">
        {(cartesian || k === 'pie' || k === 'heatmap' || k === 'number') && (
          <Field label={t('Rows on the same point')} htmlFor="o-combine">
            <select id="o-combine" value={draft.combine} onChange={(e) => set({ combine: e.target.value as Chart['combine'] })}>
              <option value="sum">{t('add up')}</option>
              <option value="mean">{t('average')}</option>
              <option value="count">{t('count the rows')}</option>
            </select>
          </Field>
        )}
        {(k === 'bar' || k === 'pie') && (
          <Field label={t('Order')} htmlFor="o-sort">
            <select id="o-sort" value={draft.sort} onChange={(e) => set({ sort: e.target.value as Chart['sort'] })}>
              <option value="data">{t('as in the data')}</option>
              <option value="desc">{t('largest first')}</option>
              <option value="asc">{t('smallest first')}</option>
            </select>
          </Field>
        )}
        {k === 'histogram' && (
          <Field label={t('Bins')} htmlFor="o-bins" hint={t('0 chooses.')}>
            <input id="o-bins" type="number" min={0} max={100} value={draft.bins} onChange={(e) => set({ bins: Math.max(0, Math.min(100, Math.floor(Number(e.target.value) || 0))) })} />
          </Field>
        )}
      </div>
      <div className="row maker__flags">
        {cartesian && <label className="check"><input type="checkbox" checked={draft.stack} onChange={(e) => set({ stack: e.target.checked })} /> {t('Stacked')}</label>}
        {k === 'bar' && <label className="check"><input type="checkbox" checked={draft.horizontal} onChange={(e) => set({ horizontal: e.target.checked })} /> {t('Horizontal bars')}</label>}
        {k === 'pie' && <label className="check"><input type="checkbox" checked={draft.donut} onChange={(e) => set({ donut: e.target.checked })} /> {t('Donut')}</label>}
      </div>
    </div>
  );
}

const numOrNull = (v: string): number | null => (v.trim() === '' || !Number.isFinite(Number(v)) ? null : Number(v));

function LookFields({ draft, set }: { draft: Chart; set: (p: Partial<Chart>) => void }) {
  const k = draft.kind;
  const axes = k === 'line' || k === 'area' || k === 'bar' || k === 'scatter' || k === 'histogram' || k === 'heatmap';
  const scale = k === 'line' || k === 'area' || k === 'bar' || k === 'scatter';
  const fmt = draft.number;
  return (
    <div className="maker__look">
      <Field label={t('Title')} htmlFor="l-title" hint={t('Say what the chart shows: “Rents rose faster than wages”.')}>
        <input id="l-title" value={draft.title} maxLength={200} onChange={(e) => set({ title: e.target.value })} />
      </Field>
      <Field label={t('Subtitle')} htmlFor="l-sub">
        <input id="l-sub" value={draft.subtitle} maxLength={200} onChange={(e) => set({ subtitle: e.target.value })} placeholder={t('Units, place, period')} />
      </Field>
      {axes && (
        <div className="maker__grid">
          <Field label={t('X axis title')} htmlFor="l-x"><input id="l-x" value={draft.xTitle} maxLength={200} onChange={(e) => set({ xTitle: e.target.value })} /></Field>
          <Field label={t('Y axis title')} htmlFor="l-y"><input id="l-y" value={draft.yTitle} maxLength={200} onChange={(e) => set({ yTitle: e.target.value })} /></Field>
        </div>
      )}
      <div className="maker__grid">
        <Field label={t('Numbers')} htmlFor="l-style">
          <select id="l-style" value={fmt.style} onChange={(e) => set({ number: { ...fmt, style: e.target.value as Chart['number']['style'] } })}>
            <option value="plain">{t('plain')}</option>
            <option value="percent">{t('percent')}</option>
            <option value="currency">{t('money')}</option>
          </select>
        </Field>
        <Field label={t('Decimals')} htmlFor="l-dec">
          <select id="l-dec" value={fmt.decimals ?? ''} onChange={(e) => set({ number: { ...fmt, decimals: e.target.value === '' ? null : Number(e.target.value) } })}>
            <option value="">{t('automatic')}</option>
            {[0, 1, 2, 3, 4].map((n) => <option key={n} value={n}>{n}</option>)}
          </select>
        </Field>
        {fmt.style === 'currency' ? (
          <Field label={t('Currency')} htmlFor="l-cur">
            <input id="l-cur" value={fmt.currency} maxLength={3} onChange={(e) => set({ number: { ...fmt, currency: e.target.value.toUpperCase() } })} placeholder="EUR" />
          </Field>
        ) : (
          <Field label={t('Unit')} htmlFor="l-unit">
            <input id="l-unit" value={fmt.unit} maxLength={20} onChange={(e) => set({ number: { ...fmt, unit: e.target.value } })} placeholder={t('km, t, people')} />
          </Field>
        )}
        <Field label={t('Written as in')} htmlFor="l-lang">
          <select id="l-lang" value={draft.lang} onChange={(e) => set({ lang: e.target.value as ChartLang })}>
            {CHART_LANGS.map((l) => <option key={l.id} value={l.id}>{l.label}</option>)}
          </select>
        </Field>
      </div>
      {scale && (
        <div className="maker__grid">
          <Field label={t('Value axis from')} htmlFor="l-min"><input id="l-min" type="number" value={draft.yMin ?? ''} placeholder={t('auto')} onChange={(e) => set({ yMin: numOrNull(e.target.value) })} /></Field>
          <Field label={t('to')} htmlFor="l-max"><input id="l-max" type="number" value={draft.yMax ?? ''} placeholder={t('auto')} onChange={(e) => set({ yMax: numOrNull(e.target.value) })} /></Field>
          {k !== 'bar' && <label className="check"><input type="checkbox" checked={draft.log} onChange={(e) => set({ log: e.target.checked })} /> {t('Log scale')}</label>}
        </div>
      )}
      {k !== 'table' && k !== 'number' && k !== 'histogram' && (
        <Field label={t('Legend')} htmlFor="l-legend">
          <select id="l-legend" value={draft.legend} onChange={(e) => set({ legend: e.target.value as Chart['legend'] })}>
            <option value="top">{t('above')}</option>
            <option value="bottom">{t('below')}</option>
            <option value="right">{t('on the right')}</option>
            <option value="none">{t('none')}</option>
          </select>
        </Field>
      )}
    </div>
  );
}

function ColourFields({ draft, table, set, palette, surface }: {
  draft: Chart; table: Table; set: (p: Partial<Chart>) => void; palette: string[]; surface: string;
}) {
  const targets = colorTargets(draft, table);
  const names = targets.names.slice(0, 30);
  const auto = (i: number) => `chart-${(targets.shared ? 0 : i) % palette.length + 1}`;
  const hex = (c: string) => { const m = /^chart-([1-8])$/.exec(c); return m ? palette[Number(m[1]) - 1] : c; };
  const warnings = targets.shared ? [] : colorWarnings(names.map((n, i) => ({ name: n, color: hex(draft.colors[n] ?? auto(i)) })), surface);
  const put = (name: string, color: string) => {
    const colors = { ...draft.colors };
    if (color) colors[name] = color;
    else delete colors[name];
    set({ colors });
  };
  if (!names.length) return <p className="panel__meta">{t('This chart colours by value: its scale follows the theme.')}</p>;
  return (
    <div className="maker__colours">
      {names.map((n, i) => {
        const value = draft.colors[n] ?? '';
        const shown = value || auto(i);
        const own = value.startsWith('#');
        return (
          <div key={n} className="maker__colour">
            <span className="maker__swatch" style={{ background: own ? value : `var(--${shown})` }} aria-hidden="true" />
            <span className="maker__colour-name">{n}</span>
            <select className="input" aria-label={t('Colour of {name}', { name: n })} value={own ? 'own' : value}
              onChange={(e) => put(n, e.target.value === 'own' ? hex(shown) : e.target.value)}>
              <option value="">{t('Automatic')}</option>
              {palette.map((_, k) => <option key={k} value={`chart-${k + 1}`}>{t('Colour {n}', { n: k + 1 })}</option>)}
              <option value="own">{t('Your own…')}</option>
            </select>
            {own && <input type="color" aria-label={t('Your colour for {name}', { name: n })} value={value} onChange={(e) => put(n, e.target.value)} />}
          </div>
        );
      })}
      {targets.names.length > names.length && <p className="field__hint">{t('The first {n} of {total} are listed.', { n: names.length, total: targets.names.length })}</p>}
      <Field label={t('Highlight')} htmlFor="c-high" hint={t('One in colour, the rest in grey: for the one the text is about.')}>
        <select id="c-high" value={draft.highlight} onChange={(e) => set({ highlight: e.target.value })}>
          <option value="">{t('None')}</option>
          {targets.names.map((n) => <option key={n} value={n}>{n}</option>)}
        </select>
      </Field>
      {warnings.length > 0 && <ul className="chart__notes chart__notes--warn">{warnings.map((w, i) => <li key={i}>{w}</li>)}</ul>}
    </div>
  );
}

// ---- AI ---------------------------------------------------------------------------------------

/**
 * An AI's chart made to fit the data, which the AI only saw summarised: steps that cannot
 * run are left out, and columns that do not fit the kind are picked again. Says what changed.
 */
function fitToData(raw: unknown, read: ReadResult, settings: ReadSettings): { chart: Chart; notes: string[] } {
  const chart = cleanChart({ ...(raw as object), read: settings });
  const opts = { decimal: read.used.decimal, dates: read.used.dates };
  const ran = runSteps(read.table, chart.steps, opts);
  const notes = ran.problems.map((p) => t('Left out its step {n}: {problem}', { n: p.step + 1, problem: p.message }));
  const steps = chart.steps.filter((_, i) => !ran.problems.some((p) => p.step === i));
  const table = ran.problems.length ? runSteps(read.table, steps, opts).table : ran.table;
  const kept = { ...chart, steps };
  const problems = chartProblems(kept, table);
  if (!problems.length) return { chart: kept, notes };
  notes.push(t('Picked the columns again: {problem}', { problem: problems[0] }));
  return { chart: suggestRoles(kept, table), notes };
}

type Idea = ChartIdea & { fitted: Chart; notes: string[] };

function AiHelp({ draft, read, trying, onTry, onUse }: {
  draft: Chart; read: ReadResult; trying: Chart | null; onTry: (c: Chart | null) => void; onUse: (c: Chart) => void;
}) {
  const settings = useAiSettings();
  const [busy, setBusy] = useState<'suggest' | 'change' | null>(null);
  const [ask, setAsk] = useState('');
  const [ideas, setIdeas] = useState<Idea[]>([]);
  const [error, setError] = useState('');
  const [notes, setNotes] = useState<string[]>([]);
  const usable = settings.data?.connections.some((c) => c.usable);

  if (settings.isPending) return <Spinner />;
  if (!usable) {
    return <p className="panel__meta">{t('Connect your own AI in')} <Link to="/settings">{t('Settings')}</Link> {t('and it can suggest charts for this data, or change one as you ask.')}</p>;
  }

  async function run(mode: 'suggest' | 'change') {
    setBusy(mode);
    setError('');
    setNotes([]);
    try {
      const summary = summarizeTable(read.table);
      const body = mode === 'suggest'
        ? { mode, summary }
        : { mode, summary, chart: cleanChart(draft) as unknown as Record<string, unknown>, ask };
      const r = await chartAi(body);
      const fitted = r.charts.map((idea) => ({ ...idea, ...(() => { const f = fitToData(idea.chart, read, draft.read); return { fitted: f.chart, notes: f.notes }; })() }));
      setIdeas(fitted);
      // A change is shown at once beside nothing else: preview it, to use or not.
      if (mode === 'change') onTry(fitted[0].fitted);
    } catch (e) {
      setError(errorText(e));
    } finally {
      setBusy(null);
    }
  }

  return (
    <div className="maker__ai">
      <p className="field__hint">{t('Your AI sees the column names, their ranges and the first rows, not the whole file.')}</p>
      <Button onClick={() => void run('suggest')} disabled={busy !== null}><Sparkles size={15} /> {busy === 'suggest' ? t('Thinking…') : t('Suggest charts')}</Button>
      {ideas.length > 0 && (
        <ul className="maker__ideas">
          {ideas.map((idea, i) => (
            <li key={i} className="maker__idea">
              <p><strong>{t(CHART_KINDS.find((k) => k.id === idea.fitted.kind)?.label ?? '')}</strong>{idea.fitted.title ? t(': {title}', { title: idea.fitted.title }) : ''}</p>
              {idea.reason && <p className="panel__meta">{idea.reason}</p>}
              {idea.notes.length > 0 && <ul className="chart__notes">{idea.notes.map((n, k) => <li key={k}>{t('To fit the data: {note}', { note: n })}</li>)}</ul>}
              <div className="row">
                <Button size="sm" aria-pressed={trying === idea.fitted} onClick={() => onTry(trying === idea.fitted ? null : idea.fitted)}>{trying === idea.fitted ? t('Showing it') : t('Show it')}</Button>
                <Button size="sm" variant="primary" onClick={() => { onUse(idea.fitted); setNotes(idea.notes); setIdeas([]); setAsk(''); }}>{t('Use this')}</Button>
              </div>
            </li>
          ))}
        </ul>
      )}
      <Field label={t('Or say what to change')} htmlFor="ai-ask">
        <textarea id="ai-ask" rows={2} value={ask} maxLength={1000} onChange={(e) => setAsk(e.target.value)} placeholder={t('Only Europe, in percent, largest first')} />
      </Field>
      <Button onClick={() => void run('change')} disabled={busy !== null || !ask.trim()}>{busy === 'change' ? t('Changing…') : t('Change it')}</Button>
      {notes.length > 0 && <ul className="chart__notes" role="status">{notes.map((n, k) => <li key={k}>{t('To fit the data: {note}', { note: n })}</li>)}</ul>}
      {error && <p className="form-error" role="alert">{error}</p>}
    </div>
  );
}
