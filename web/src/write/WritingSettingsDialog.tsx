// The writing settings of a project (lot 4): its preset (how the piece is laid out and
// exported), how sources are cited, the style the AI writes in, and a target length. They
// are part of the board, so they sync and travel in an export.

import { useEffect, useState, type FormEvent } from 'react';
import type { Op } from '@paperclip/core/ops';
import { CITATION_STYLES, PRESETS, WRITING_LIMITS, presetOf, type CitationStyle, type PresetId, type Writing } from '@paperclip/core/writing';
import { Button, Dialog, Field } from '../components/ui.tsx';

export function WritingSettingsDialog({ open, onClose, writing, dispatch }: {
  open: boolean; onClose: () => void; writing: Writing; dispatch: (op: Op) => string | null;
}) {
  const [preset, setPreset] = useState<PresetId>(presetOf(writing.preset).id);
  const [citations, setCitations] = useState<CitationStyle>(writing.citations);
  const [style, setStyle] = useState(writing.style);
  const [length, setLength] = useState(writing.length == null ? '' : String(writing.length));
  const [error, setError] = useState('');

  useEffect(() => {
    if (!open) return;
    setPreset(presetOf(writing.preset).id);
    setCitations(writing.citations);
    setStyle(writing.style);
    setLength(writing.length == null ? '' : String(writing.length));
    setError('');
  }, [open]); // eslint-disable-line react-hooks/exhaustive-deps

  function save(e: FormEvent) {
    e.preventDefault();
    const n = length.trim() === '' ? null : Number(length);
    const err = dispatch({ op: 'updateWriting', patch: { preset, citations, style, length: n } });
    if (err) { setError(err); return; }
    onClose();
  }

  return (
    <Dialog open={open} onClose={onClose} title="Writing settings" wide>
      <form className="form" onSubmit={save}>
        <fieldset className="choices">
          <legend>What you are writing</legend>
          {PRESETS.map((p) => (
            <label key={p.id} className="choice">
              <input type="radio" name="preset" checked={preset === p.id}
                onChange={() => { setPreset(p.id); setCitations(p.citations); }} />
              <span><strong>{p.label}</strong><span className="muted">{p.help}</span></span>
            </label>
          ))}
        </fieldset>
        <p className="muted">Changing it changes the layout and the exports, not the board: add the sections you need on the board.</p>
        <fieldset className="choices">
          <legend>Citations</legend>
          {CITATION_STYLES.map((c) => (
            <label key={c.id} className="choice">
              <input type="radio" name="citations" checked={citations === c.id} onChange={() => setCitations(c.id)} />
              <span><strong>{c.label}</strong><span className="muted">{c.help}</span></span>
            </label>
          ))}
        </fieldset>
        <Field label="Style" htmlFor="ws-style" hint="For your AI: who reads the piece, its tone, what to avoid.">
          <textarea id="ws-style" rows={3} value={style} maxLength={WRITING_LIMITS.style} onChange={(e) => setStyle(e.target.value)}
            placeholder="For a general audience. Short sentences, no jargon." />
        </Field>
        <Field label="Target length, in words" htmlFor="ws-length" hint="Leave empty for none.">
          <input id="ws-length" type="number" inputMode="numeric" min={1} max={WRITING_LIMITS.length} step={1} value={length} onChange={(e) => setLength(e.target.value)} />
        </Field>
        {error && <p className="form-error" role="alert">{error}</p>}
        <div className="row row--end">
          <Button onClick={onClose}>Cancel</Button>
          <Button type="submit" variant="primary">Save</Button>
        </div>
      </form>
    </Dialog>
  );
}
