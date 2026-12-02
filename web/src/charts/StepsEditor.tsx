// The steps that shape a table before it is drawn (lot 8), as a list: each one edited in
// place, removed or moved, and any that cannot run marked with the reason. A step offers
// the columns as they are at that point of the list, after the steps above it.

import { ArrowDown, ArrowUp, X } from 'lucide-react';
import { COLUMN_TYPES, DATA_LIMITS, type Column, type ColumnType } from '@paperclip/core/data';
import { AGGREGATES, FILTER_OPS, FORMULA_FUNCTIONS, MAX_STEPS, STEP_LABELS, type Aggregate, type FilterOp, type Step, type StepName, type StepProblem } from '@paperclip/core/steps';
import { Button, IconButton } from '../components/ui.tsx';

type Props = {
  steps: Step[];
  /** The columns before each step. */
  before: Column[][];
  /** The columns of the file, before any step. */
  start: Column[];
  /** The columns after the last step: what a new step starts from. */
  end: Column[];
  problems: StepProblem[];
  onChange: (steps: Step[]) => void;
};

function newStep(name: StepName, cols: Column[]): Step {
  const first = cols[0]?.name ?? '';
  const number = cols.find((c) => c.type === 'number')?.name ?? first;
  const label = cols.find((c) => c.type !== 'number')?.name ?? first;
  switch (name) {
    case 'hide': return { do: 'hide', columns: [] };
    case 'rename': return { do: 'rename', from: first, to: '' };
    case 'type': return { do: 'type', column: first, type: 'category' };
    case 'filter': return { do: 'filter', column: first, op: '=', value: '' };
    case 'sort': return { do: 'sort', column: number, desc: true };
    case 'top': return { do: 'top', n: 10 };
    case 'replace': return { do: 'replace', column: label, from: '', to: '' };
    case 'group': return { do: 'group', by: label ? [label] : [], values: [{ column: number, fn: 'sum' }] };
    case 'longer': return { do: 'longer', keep: label ? [label] : [], names: 'Name', values: 'Value' };
    case 'wider': return { do: 'wider', names: label, values: number };
    case 'compute': return { do: 'compute', name: 'New column', formula: '' };
  }
}

export function StepsEditor({ steps, before, start, end, problems, onChange }: Props) {
  const put = (i: number, s: Step) => onChange(steps.map((x, j) => (j === i ? s : x)));
  const move = (i: number, by: number) => {
    const next = [...steps];
    const [s] = next.splice(i, 1);
    next.splice(i + by, 0, s);
    onChange(next);
  };
  return (
    <div className="steps">
      {!steps.length && <p className="panel__meta">The file is drawn as it is. Steps filter, reshape or add to it; the file itself never changes.</p>}
      <ol className="steps__list">
        {steps.map((s, i) => {
          const problem = problems.find((p) => p.step === i);
          return (
            <li key={i} className={`step${problem ? ' step--problem' : ''}`}>
              <div className="step__head">
                <span className="step__name">{i + 1}. {STEP_LABELS[s.do]}</span>
                <span className="step__tools">
                  <IconButton label="Move up" disabled={i === 0} onClick={() => move(i, -1)}><ArrowUp size={14} /></IconButton>
                  <IconButton label="Move down" disabled={i === steps.length - 1} onClick={() => move(i, 1)}><ArrowDown size={14} /></IconButton>
                  <IconButton label="Remove the step" onClick={() => onChange(steps.filter((_, j) => j !== i))}><X size={14} /></IconButton>
                </span>
              </div>
              <StepFields step={s} cols={before[i] ?? start} onChange={(x) => put(i, x)} />
              {problem && <p className="step__problem" role="note">Skipped: {problem.message}</p>}
            </li>
          );
        })}
      </ol>
      {steps.length < MAX_STEPS && (
        <select className="input" value="" aria-label="Add a step"
          onChange={(e) => { if (e.target.value) onChange([...steps, newStep(e.target.value as StepName, end)]); }}>
          <option value="">Add a step…</option>
          {(Object.keys(STEP_LABELS) as StepName[]).map((k) => <option key={k} value={k}>{STEP_LABELS[k]}</option>)}
        </select>
      )}
    </div>
  );
}

function ColumnSelect({ value, cols, onChange, label, allowNone }: { value: string; cols: Column[]; onChange: (v: string) => void; label: string; allowNone?: string }) {
  const known = cols.some((c) => c.name === value);
  return (
    <select className="input" aria-label={label} value={value} onChange={(e) => onChange(e.target.value)}>
      {allowNone !== undefined && <option value="">{allowNone}</option>}
      {!known && value && <option value={value}>{value} (gone)</option>}
      {cols.map((c) => <option key={c.name} value={c.name}>{c.name}</option>)}
    </select>
  );
}

/** Columns to tick. Names no longer in the table stay listed, so they can be unticked. */
export function ColumnChecks({ value, cols, onChange, label }: { value: string[]; cols: { name: string }[]; onChange: (v: string[]) => void; label: string }) {
  const names = [...cols.map((c) => c.name), ...value.filter((v) => !cols.some((c) => c.name === v))];
  return (
    <fieldset className="checks">
      <legend className="sr-only">{label}</legend>
      {names.map((n) => (
        <label key={n} className="check">
          <input type="checkbox" checked={value.includes(n)}
            onChange={(e) => onChange(e.target.checked ? [...value, n] : value.filter((v) => v !== n))} /> {n}
        </label>
      ))}
    </fieldset>
  );
}

function StepFields({ step, cols, onChange }: { step: Step; cols: Column[]; onChange: (s: Step) => void }) {
  switch (step.do) {
    case 'hide':
      return <ColumnChecks label="Columns to hide" value={step.columns} cols={cols} onChange={(columns) => onChange({ ...step, columns })} />;
    case 'rename':
      return (
        <div className="step__row">
          <ColumnSelect label="Column" value={step.from} cols={cols} onChange={(from) => onChange({ ...step, from })} />
          <span>to</span>
          <input className="input" aria-label="New name" value={step.to} maxLength={120} onChange={(e) => onChange({ ...step, to: e.target.value })} />
        </div>
      );
    case 'type':
      return (
        <div className="step__row">
          <ColumnSelect label="Column" value={step.column} cols={cols} onChange={(column) => onChange({ ...step, column })} />
          <span>is</span>
          <select className="input" aria-label="Type" value={step.type} onChange={(e) => onChange({ ...step, type: e.target.value as ColumnType })}>
            {COLUMN_TYPES.map((t) => <option key={t.id} value={t.id}>{t.label}</option>)}
          </select>
        </div>
      );
    case 'filter':
      return (
        <div className="step__row">
          <ColumnSelect label="Column" value={step.column} cols={cols} onChange={(column) => onChange({ ...step, column })} />
          <select className="input" aria-label="Condition" value={step.op} onChange={(e) => onChange({ ...step, op: e.target.value as FilterOp })}>
            {FILTER_OPS.map((o) => <option key={o.id} value={o.id}>{o.label}</option>)}
          </select>
          {step.op !== 'empty' && step.op !== 'notEmpty' && (
            <input className="input" aria-label="Value" value={step.value} maxLength={200} onChange={(e) => onChange({ ...step, value: e.target.value })} />
          )}
        </div>
      );
    case 'sort':
      return (
        <div className="step__row">
          <ColumnSelect label="Column" value={step.column} cols={cols} onChange={(column) => onChange({ ...step, column })} />
          <select className="input" aria-label="Order" value={step.desc ? 'desc' : 'asc'} onChange={(e) => onChange({ ...step, desc: e.target.value === 'desc' })}>
            <option value="desc">largest first</option>
            <option value="asc">smallest first</option>
          </select>
        </div>
      );
    case 'top':
      return (
        <div className="step__row">
          <span>Keep the first</span>
          <input className="input input--num" type="number" min={1} max={DATA_LIMITS.rows} aria-label="Rows" value={step.n}
            onChange={(e) => onChange({ ...step, n: Math.min(DATA_LIMITS.rows, Math.max(1, Math.floor(Number(e.target.value) || 1))) })} />
          <span>rows</span>
        </div>
      );
    case 'replace':
      return (
        <div className="step__row">
          <span>In</span>
          <ColumnSelect label="Column" value={step.column} cols={cols} onChange={(column) => onChange({ ...step, column })} />
          <input className="input" aria-label="Replace" placeholder="this value (empty: the empty cells)" value={step.from} onChange={(e) => onChange({ ...step, from: e.target.value })} />
          <span>by</span>
          <input className="input" aria-label="By" value={step.to} onChange={(e) => onChange({ ...step, to: e.target.value })} />
        </div>
      );
    case 'group':
      return (
        <div className="step__group">
          <span className="field__hint">One row per value of</span>
          <ColumnChecks label="Group by" value={step.by} cols={cols} onChange={(by) => onChange({ ...step, by })} />
          <span className="field__hint">with</span>
          {step.values.map((v, k) => (
            <div key={k} className="step__row">
              <select className="input" aria-label="Summary" value={v.fn}
                onChange={(e) => onChange({ ...step, values: step.values.map((x, j) => (j === k ? { ...x, fn: e.target.value as Aggregate } : x)) })}>
                {AGGREGATES.map((a) => <option key={a.id} value={a.id}>{a.label}</option>)}
              </select>
              <span>of</span>
              <ColumnSelect label="Column" value={v.column} cols={cols} allowNone={v.fn === 'count' ? 'rows' : undefined}
                onChange={(column) => onChange({ ...step, values: step.values.map((x, j) => (j === k ? { ...x, column } : x)) })} />
              {step.values.length > 1 && (
                <IconButton label="Remove" onClick={() => onChange({ ...step, values: step.values.filter((_, j) => j !== k) })}><X size={14} /></IconButton>
              )}
            </div>
          ))}
          <Button size="sm" variant="ghost" onClick={() => onChange({ ...step, values: [...step.values, { column: cols.find((c) => c.type === 'number')?.name ?? '', fn: 'sum' }] })}>Add a summary</Button>
        </div>
      );
    case 'longer':
      return (
        <div className="step__group">
          <span className="field__hint">Keep these columns; every other one becomes rows</span>
          <ColumnChecks label="Columns to keep" value={step.keep} cols={cols} onChange={(keep) => onChange({ ...step, keep })} />
          <div className="step__row">
            <span>Their names go in</span>
            <input className="input" aria-label="Names column" value={step.names} maxLength={120} onChange={(e) => onChange({ ...step, names: e.target.value })} />
            <span>and their values in</span>
            <input className="input" aria-label="Values column" value={step.values} maxLength={120} onChange={(e) => onChange({ ...step, values: e.target.value })} />
          </div>
        </div>
      );
    case 'wider':
      return (
        <div className="step__row">
          <span>One column per value of</span>
          <ColumnSelect label="Names from" value={step.names} cols={cols} onChange={(names) => onChange({ ...step, names })} />
          <span>filled with</span>
          <ColumnSelect label="Values from" value={step.values} cols={cols} onChange={(values) => onChange({ ...step, values })} />
        </div>
      );
    case 'compute':
      return (
        <div className="step__group">
          <div className="step__row">
            <input className="input" aria-label="Name of the new column" value={step.name} maxLength={120} onChange={(e) => onChange({ ...step, name: e.target.value })} />
            <span>=</span>
            <input className="input grow mono" aria-label="Formula" placeholder="[Population] / sum([Population]) * 100" value={step.formula} maxLength={500}
              onChange={(e) => onChange({ ...step, formula: e.target.value })} />
          </div>
          <span className="field__hint">
            Columns in [brackets], + − × ÷ (* /) and ^, and {Object.keys(FORMULA_FUNCTIONS).join(', ')}.
          </span>
        </div>
      );
  }
}
