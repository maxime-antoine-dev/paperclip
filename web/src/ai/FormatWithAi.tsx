import { useState } from 'react';
import { Sparkles } from 'lucide-react';
import { SOURCE_KIND_LABEL, type SourceFields } from '@paperclip/core/sources';
import { Button, Spinner } from '../components/ui.tsx';
import { errorText } from '../server/client.ts';
import { t } from '../lib/i18n.ts';
import { formatSource, useAiSettings, type FormattedSource } from '../server/ai.ts';

/** The fields an AI may fill in, in the order the form shows them. */
const FIELDS = [
  ['title', t('Title')], ['url', t('Link')], ['kind', t('Kind')], ['authors', t('Authors')], ['year', t('Year')], ['pages', t('Pages')],
  ['publishedIn', t('Published in')], ['publisher', t('Publisher')], ['doi', 'DOI'], ['isbn', 'ISBN'], ['accessed', t('Accessed')], ['check', t('To check')],
] as const satisfies readonly (readonly [keyof SourceFields, string])[];

type Key = (typeof FIELDS)[number][0];

const shown = (k: Key, v: unknown): string => {
  if (v == null || v === '') return '';
  if (k === 'kind') { const label = SOURCE_KIND_LABEL[v as SourceFields['kind']]; return label ? t(label) : String(v); }
  if (Array.isArray(v)) return v.join('; ');
  return String(v);
};

/**
 * Format with AI (lot 3): the AI reads a pasted reference, or the source as saved, and
 * proposes citation fields. Nothing changes until the person picks which proposals to take;
 * a field already filled is only replaced if they tick it.
 */
export function FormatWithAi({ sourceId, current, onApply }: {
  /** Editing a saved source: the AI reads it from the library. Adding: a pasted reference. */
  sourceId?: string;
  current: Partial<SourceFields>;
  onApply: (patch: Partial<SourceFields>) => void;
}) {
  const settings = useAiSettings();
  const [open, setOpen] = useState(false);
  const [text, setText] = useState('');
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState('');
  const [result, setResult] = useState<FormattedSource | null>(null);
  const [picked, setPicked] = useState<Set<Key>>(new Set());

  if (!(settings.data?.connections ?? []).some((c) => c.usable)) return null;

  const differs = (k: Key) => result && shown(k, result.fields[k]) !== '' && shown(k, result.fields[k]) !== shown(k, current[k]);

  async function run() {
    setBusy(true);
    setError('');
    setResult(null);
    try {
      const r = await formatSource(sourceId ? { sourceId } : { text: text.trim() });
      setResult(r);
      // Empty fields are taken by default; filled ones only if the person ticks them.
      setPicked(new Set(FIELDS.map(([k]) => k).filter((k) => shown(k, r.fields[k]) !== '' && shown(k, r.fields[k]) !== shown(k, current[k]) && shown(k, current[k]) === '')));
    } catch (e) {
      setError(errorText(e));
    } finally {
      setBusy(false);
    }
  }

  function apply() {
    if (!result) return;
    const patch: Record<string, unknown> = {};
    for (const k of picked) patch[k] = result.fields[k];
    if (picked.has('kind')) patch.kindUnsure = false;
    onApply(patch as Partial<SourceFields>);
    setResult(null);
    setOpen(false);
    setText('');
  }

  const toggle = (k: Key) => setPicked((p) => { const n = new Set(p); if (n.has(k)) n.delete(k); else n.add(k); return n; });
  const rows = FIELDS.filter(([k]) => differs(k));

  if (!open) {
    return (
      <div>
        <Button size="sm" onClick={() => { setOpen(true); if (sourceId) void run(); }}>
          <Sparkles size={15} /> {sourceId ? t('Fix with AI') : t('Fill in with AI')}
        </Button>
      </div>
    );
  }

  return (
    <div className="ai-format">
      {!sourceId && !result && (
        <>
          <label className="field__label" htmlFor="ai-ref">{t('Paste a reference or a link')}</label>
          <textarea id="ai-ref" rows={3} className="input" maxLength={4000} value={text} onChange={(e) => setText(e.target.value)}
            placeholder={t('Kahneman, D. (2011). Thinking, Fast and Slow. Farrar, Straus and Giroux.')} />
          <div className="row">
            <Button size="sm" variant="primary" disabled={busy || !text.trim()} onClick={run}><Sparkles size={15} /> {t('Fill in')}</Button>
            <Button size="sm" onClick={() => setOpen(false)}>{t('Cancel')}</Button>
          </div>
        </>
      )}
      {busy && <p className="chat__status"><Spinner label={t('Formatting')} /> {t('The AI is reading the reference…')}</p>}
      {error && (
        <>
          <p className="form-error" role="alert">{error}</p>
          {sourceId && <div className="row"><Button size="sm" onClick={run}>{t('Try again')}</Button><Button size="sm" onClick={() => setOpen(false)}>{t('Close')}</Button></div>}
        </>
      )}
      {result && (
        <>
          <p className="panel__meta">{t('Proposed by {model}. Tick what to take; check it against the source.', { model: result.model })}</p>
          {rows.length ? (
            <ul className="ai-format__list">
              {rows.map(([k, label]) => (
                <li key={k}>
                  <label className="check">
                    <input type="checkbox" checked={picked.has(k)} onChange={() => toggle(k)} />
                    <span>
                      <strong>{label}</strong>{' '}
                      {shown(k, current[k]) && <><del>{shown(k, current[k])}</del> → </>}
                      <ins>{shown(k, result.fields[k])}</ins>
                    </span>
                  </label>
                </li>
              ))}
            </ul>
          ) : <p>{t('The AI has nothing to add or change.')}</p>}
          {result.notes.length > 0 && <ul className="ai-format__notes">{result.notes.map((n, i) => <li key={i}>{n}</li>)}</ul>}
          <div className="row">
            {rows.length > 0 && <Button size="sm" variant="primary" disabled={!picked.size} onClick={apply}>{picked.size === rows.length ? t('Use all') : t('Use the ticked fields')}</Button>}
            <Button size="sm" onClick={() => { setResult(null); setOpen(false); }}>{rows.length ? t('Discard') : t('Close')}</Button>
          </div>
        </>
      )}
    </div>
  );
}
