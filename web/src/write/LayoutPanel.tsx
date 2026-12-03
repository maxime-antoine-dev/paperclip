// The document's styles and page (lot 26), beside the page in Write mode. Each change is
// saved at once as an `updateWriting` change of the layout, so the page shows it as it is
// made, others see it live, and undo takes it back. Typed numbers and text are saved when
// the field is left or Enter is pressed, not at each key.

import { useEffect, useId, useRef, useState, type KeyboardEvent } from 'react';
import { AlignCenter, AlignJustify, AlignLeft, AlignRight, Bold, Italic, RotateCcw, Underline } from 'lucide-react';
import { FONTS, type FontId } from '@paperclip/core/fonts';
import {
  ALIGNS, CAPS, CAPTION_PLACES, FIGURE_ALIGNS, LAYOUT_LIMITS, PAPER_INK, NUMBER_PLACES, NUMBER_STYLES, PAGE_SIZES, TEXT_KINDS,
  type Align, type CaptionPlace, type Caps, type FigureAlign, type Layout, type LayoutPatch, type NumberPlace, type NumberStyle, type PageSize, type TextKind, type TextStyle,
} from '@paperclip/core/layout';
import type { Op } from '@paperclip/core/ops';
import { t } from '../lib/i18n.ts';
import { Button, Field, onRadioKeys, SidePanel } from '../components/ui.tsx';

const ALIGN_ICON: Record<Align, typeof AlignLeft> = { left: AlignLeft, center: AlignCenter, right: AlignRight, justify: AlignJustify };

/** A number typed in a field, saved when the field is left or Enter is pressed. */
function NumberField({ id, label, value, min, max, step, onCommit, hint }: {
  id: string; label: string; value: number; min: number; max: number; step: number; onCommit: (n: number) => void; hint?: string;
}) {
  const [draft, setDraft] = useState(String(value));
  useEffect(() => setDraft(String(value)), [value]);
  const commit = () => {
    const n = Number(draft);
    if (draft.trim() === '' || !Number.isFinite(n)) { setDraft(String(value)); return; }
    if (n !== value) onCommit(n);
  };
  return (
    <Field label={label} htmlFor={id} hint={hint}>
      <input id={id} type="number" inputMode="decimal" min={min} max={max} step={step} value={draft}
        onChange={(e) => setDraft(e.target.value)} onBlur={commit}
        onKeyDown={(e) => { if (e.key === 'Enter') { e.preventDefault(); commit(); } }} />
    </Field>
  );
}

/**
 * A colour, sent once chosen: the picker reports every step of a drag, which would each be a
 * change in the history. It is sent when the picker is left, or a moment after it stops.
 */
function ColorField({ id, value, onCommit }: { id: string; value: string; onCommit: (c: string) => void }) {
  const [draft, setDraft] = useState(value || PAPER_INK);
  const timer = useRef<number | null>(null);
  useEffect(() => setDraft(value || PAPER_INK), [value]);
  useEffect(() => () => { if (timer.current != null) clearTimeout(timer.current); }, []);
  const commit = (c: string) => {
    if (timer.current != null) { clearTimeout(timer.current); timer.current = null; }
    if (c !== (value || PAPER_INK)) onCommit(c);
  };
  return (
    <input id={id} type="color" value={draft} onBlur={() => commit(draft)}
      onChange={(e) => {
        const c = e.target.value;
        setDraft(c);
        if (timer.current != null) clearTimeout(timer.current);
        timer.current = window.setTimeout(() => commit(c), 600);
      }} />
  );
}

/** A line of text, saved when the field is left or Enter is pressed. */
function LineField({ id, label, value, max, onCommit, hint, placeholder }: {
  id: string; label: string; value: string; max: number; onCommit: (s: string) => void; hint?: string; placeholder?: string;
}) {
  const [draft, setDraft] = useState(value);
  useEffect(() => setDraft(value), [value]);
  const commit = () => { if (draft.trim() !== value) onCommit(draft); };
  return (
    <Field label={label} htmlFor={id} hint={hint}>
      <input id={id} value={draft} maxLength={max} placeholder={placeholder} onChange={(e) => setDraft(e.target.value)} onBlur={commit}
        onKeyDown={(e: KeyboardEvent) => { if (e.key === 'Enter') { e.preventDefault(); commit(); } }} />
    </Field>
  );
}

export function LayoutPanel({ open, onClose, layout, dispatch }: {
  open: boolean; onClose: () => void; layout: Layout; dispatch: (op: Op) => string | null;
}) {
  const id = useId();
  const [kind, setKind] = useState<TextKind>('body');
  const [error, setError] = useState('');
  useEffect(() => { if (open) setError(''); }, [open]);
  if (!open) return null;

  const change = (patch: LayoutPatch) => setError(dispatch({ op: 'updateWriting', patch: { layout: patch } }) ?? '');
  const s = layout.styles[kind];
  const setStyle = (over: Partial<TextStyle>) => change({ styles: { [kind]: over } });
  const page = layout.page;
  const figures = layout.figures;
  const info = TEXT_KINDS.find((k) => k.id === kind)!;
  const fontGroups = [{ kind: 'serif', label: t('Serif') }, { kind: 'sans', label: t('Sans serif') }, { kind: 'mono', label: t('Monospace') }] as const;
  const marginLabel = { top: t('Top'), right: t('Right'), bottom: t('Bottom'), left: t('Left') };

  return (
    <SidePanel title={t('Layout')} onClose={onClose} className="panel--settings panel--layout">
      <div className="form">
        <p className="muted">{t('How the piece looks in Write mode, its print view, Word and its published page. Each change is saved at once.')}</p>

        <fieldset className="layout__group">
          <legend>{t('Text')}</legend>
          <Field label={t('Type of text')} htmlFor={`${id}-kind`} hint={t(info.help)}>
            <select id={`${id}-kind`} value={kind} onChange={(e) => setKind(e.target.value as TextKind)}>
              {TEXT_KINDS.map((k) => <option key={k.id} value={k.id}>{t(k.label)}</option>)}
            </select>
          </Field>
          <Field label={t('Font')} htmlFor={`${id}-font`}>
            <select id={`${id}-font`} value={s.font} onChange={(e) => setStyle({ font: e.target.value as FontId })}>
              {fontGroups.map((g) => (
                <optgroup key={g.kind} label={g.label}>
                  {FONTS.filter((f) => f.kind === g.kind).map((f) => <option key={f.id} value={f.id}>{f.family}</option>)}
                </optgroup>
              ))}
            </select>
          </Field>
          <div className="layout__row">
            <NumberField id={`${id}-size`} label={t('Size (pt)')} value={s.size} min={LAYOUT_LIMITS.size[0]} max={LAYOUT_LIMITS.size[1]} step={0.5} onCommit={(n) => setStyle({ size: n })} />
            <div className="field">
              <span className="field__label" id={`${id}-look`}>{t('Look')}</span>
              <div className="seg seg--icons" role="group" aria-labelledby={`${id}-look`}>
                <button type="button" aria-pressed={s.bold} onClick={() => setStyle({ bold: !s.bold })} aria-label={t('Bold')} title={t('Bold')}><Bold size={15} /></button>
                <button type="button" aria-pressed={s.italic} onClick={() => setStyle({ italic: !s.italic })} aria-label={t('Italic')} title={t('Italic')}><Italic size={15} /></button>
                <button type="button" aria-pressed={s.underline} onClick={() => setStyle({ underline: !s.underline })} aria-label={t('Underline')} title={t('Underline')}><Underline size={15} /></button>
              </div>
            </div>
          </div>
          <div className="layout__row">
            <div className="field">
              <label className="field__label" htmlFor={`${id}-color`}>{t('Colour')}</label>
              <div className="layout__color">
                <ColorField id={`${id}-color`} value={s.color} onCommit={(c) => setStyle({ color: c })} />
                <Button size="sm" variant="ghost" disabled={!s.color} onClick={() => setStyle({ color: '' })}>{t('Ink')}</Button>
              </div>
            </div>
            <Field label={t('Capitals')} htmlFor={`${id}-caps`}>
              <select id={`${id}-caps`} value={s.caps} onChange={(e) => setStyle({ caps: e.target.value as Caps })}>
                {CAPS.map((c) => <option key={c.id} value={c.id}>{t(c.label)}</option>)}
              </select>
            </Field>
          </div>
          <div className="field">
            <span className="field__label" id={`${id}-align`}>{t('Alignment')}</span>
            <div className="seg seg--icons" role="radiogroup" aria-labelledby={`${id}-align`} onKeyDown={onRadioKeys}>
              {ALIGNS.map((a) => {
                const Icon = ALIGN_ICON[a.id];
                return (
                  <button key={a.id} type="button" role="radio" aria-checked={s.align === a.id} tabIndex={s.align === a.id ? 0 : -1}
                    aria-label={t(a.label)} title={t(a.label)} onClick={() => setStyle({ align: a.id })}><Icon size={15} /></button>
                );
              })}
            </div>
          </div>
          <div className="layout__row">
            <NumberField id={`${id}-lh`} label={t('Line height')} value={s.lineHeight} min={LAYOUT_LIMITS.lineHeight[0]} max={LAYOUT_LIMITS.lineHeight[1]} step={0.05} onCommit={(n) => setStyle({ lineHeight: n })} />
            <NumberField id={`${id}-indent`} label={t('Indent (pt)')} value={s.indent} min={LAYOUT_LIMITS.indent[0]} max={LAYOUT_LIMITS.indent[1]} step={0.5} onCommit={(n) => setStyle({ indent: n })} />
          </div>
          {kind !== 'references' && (
            <NumberField id={`${id}-first`} label={t('First line further in (pt)')} value={s.firstLine} min={LAYOUT_LIMITS.firstLine[0]} max={LAYOUT_LIMITS.firstLine[1]} step={0.5}
              hint={t('The first line of each paragraph, as in a book.')} onCommit={(n) => setStyle({ firstLine: n })} />
          )}
          <div className="layout__row">
            <NumberField id={`${id}-before`} label={t('Space before (pt)')} value={s.spaceBefore} min={LAYOUT_LIMITS.space[0]} max={LAYOUT_LIMITS.space[1]} step={0.5} onCommit={(n) => setStyle({ spaceBefore: n })} />
            <NumberField id={`${id}-after`} label={t('Space after (pt)')} value={s.spaceAfter} min={LAYOUT_LIMITS.space[0]} max={LAYOUT_LIMITS.space[1]} step={0.5} onCommit={(n) => setStyle({ spaceAfter: n })} />
          </div>
          <div><Button size="sm" onClick={() => change({ styles: { [kind]: null } })}><RotateCcw size={14} /> {t('Back to the preset’s style')}</Button></div>
        </fieldset>

        <fieldset className="layout__group">
          <legend>{t('Page')}</legend>
          <div className="layout__row">
            <Field label={t('Paper')} htmlFor={`${id}-paper`}>
              <select id={`${id}-paper`} value={page.size} onChange={(e) => change({ page: { size: e.target.value as PageSize } })}>
                {PAGE_SIZES.map((p) => <option key={p.id} value={p.id}>{t(p.label)}</option>)}
              </select>
            </Field>
            <label className="check layout__check"><input type="checkbox" checked={page.titlePage} onChange={(e) => change({ page: { titlePage: e.target.checked } })} /> {t('Title on its own page')}</label>
          </div>
          <label className="check"><input type="checkbox" checked={page.sectionBreak} onChange={(e) => change({ page: { sectionBreak: e.target.checked } })} /> {t('Each section on a new page')}</label>
          <p className="field__label">{t('Margins (mm)')}</p>
          <div className="layout__row layout__row--4">
            {(['top', 'right', 'bottom', 'left'] as const).map((m) => (
              <NumberField key={m} id={`${id}-m-${m}`} label={marginLabel[m]} value={page.margins[m]}
                min={LAYOUT_LIMITS.margin[0]} max={LAYOUT_LIMITS.margin[1]} step={0.5} onCommit={(n) => change({ page: { margins: { [m]: n } } })} />
            ))}
          </div>

          <label className="check"><input type="checkbox" checked={page.numbers.show} onChange={(e) => change({ page: { numbers: { show: e.target.checked } } })} /> {t('Page numbers')}</label>
          {page.numbers.show && (
            <>
              <div className="layout__row">
                <NumberField id={`${id}-from`} label={t('From page')} value={page.numbers.from} min={LAYOUT_LIMITS.from[0]} max={LAYOUT_LIMITS.from[1]} step={1}
                  hint={t('Counting the title page and the contents.')} onCommit={(n) => change({ page: { numbers: { from: n } } })} />
                <NumberField id={`${id}-start`} label={t('Starting at')} value={page.numbers.start} min={LAYOUT_LIMITS.start[0]} max={LAYOUT_LIMITS.start[1]} step={1}
                  onCommit={(n) => change({ page: { numbers: { start: n } } })} />
              </div>
              <div className="layout__row">
                <Field label={t('Where')} htmlFor={`${id}-place`}>
                  <select id={`${id}-place`} value={page.numbers.place} onChange={(e) => change({ page: { numbers: { place: e.target.value as NumberPlace } } })}>
                    {NUMBER_PLACES.map((p) => <option key={p.id} value={p.id}>{t(p.label)}</option>)}
                  </select>
                </Field>
                <Field label={t('Numbers')} htmlFor={`${id}-nstyle`}>
                  <select id={`${id}-nstyle`} value={page.numbers.style} onChange={(e) => change({ page: { numbers: { style: e.target.value as NumberStyle } } })}>
                    {NUMBER_STYLES.map((n) => <option key={n.id} value={n.id}>{t(n.label)}</option>)}
                  </select>
                </Field>
              </div>
            </>
          )}
          <LineField id={`${id}-header`} label={t('Header')} value={page.header} max={LAYOUT_LIMITS.line} placeholder="{title}"
            hint={t('A line at the top of every page but the title page. {title} is the piece’s title.')} onCommit={(v) => change({ page: { header: v } })} />
          <LineField id={`${id}-footer`} label={t('Footer')} value={page.footer} max={LAYOUT_LIMITS.line}
            hint={t('A line at the bottom of every page but the title page.')} onCommit={(v) => change({ page: { footer: v } })} />

          <label className="check"><input type="checkbox" checked={page.contents.show} onChange={(e) => change({ page: { contents: { show: e.target.checked } } })} /> {t('Table of contents')}</label>
          {page.contents.show && (
            <div className="layout__row">
              <Field label={t('Down to')} htmlFor={`${id}-depth`}>
                <select id={`${id}-depth`} value={page.contents.depth} onChange={(e) => change({ page: { contents: { depth: Number(e.target.value) as 1 | 2 | 3 } } })}>
                  <option value={1}>{t('Heading 1')}</option>
                  <option value={2}>{t('Heading 2')}</option>
                  <option value={3}>{t('Heading 3')}</option>
                </select>
              </Field>
              <LineField id={`${id}-ctitle`} label={t('Its title')} value={page.contents.title} max={LAYOUT_LIMITS.contentsTitle}
                placeholder={t('Contents')} onCommit={(v) => change({ page: { contents: { title: v } } })} />
            </div>
          )}
          <div><Button size="sm" onClick={() => change({ page: null })}><RotateCcw size={14} /> {t('Back to the preset’s page')}</Button></div>
        </fieldset>

        <fieldset className="layout__group">
          <legend>{t('Figures')}</legend>
          <p className="field__hint">{t('Pictures and charts in the piece. A block’s own width, side and page break are in its menu, in Write mode.')}</p>
          <div className="layout__row">
            <NumberField id={`${id}-fwidth`} label={t('Width (% of the text)')} value={figures.width} min={LAYOUT_LIMITS.figureWidth[0]} max={LAYOUT_LIMITS.figureWidth[1]} step={1}
              onCommit={(n) => change({ figures: { width: n } })} />
            <Field label={t('Side')} htmlFor={`${id}-fside`}>
              <select id={`${id}-fside`} value={figures.align} onChange={(e) => change({ figures: { align: e.target.value as FigureAlign } })}>
                {FIGURE_ALIGNS.map((a) => <option key={a.id} value={a.id}>{t(a.label)}</option>)}
              </select>
            </Field>
          </div>
          <Field label={t('Captions')} htmlFor={`${id}-fcap`}>
            <select id={`${id}-fcap`} value={figures.caption} onChange={(e) => change({ figures: { caption: e.target.value as CaptionPlace } })}>
              {CAPTION_PLACES.map((c) => <option key={c.id} value={c.id}>{t(c.label)}</option>)}
            </select>
          </Field>
          <label className="check"><input type="checkbox" checked={figures.numbered} onChange={(e) => change({ figures: { numbered: e.target.checked } })} /> {t('Number them (Figure 1, Figure 2…)')}</label>
          {figures.numbered && (
            <LineField id={`${id}-flabel`} label={t('The word before the number')} value={figures.label} max={LAYOUT_LIMITS.figureLabel}
              placeholder={t('Figure')} onCommit={(v) => change({ figures: { label: v } })} />
          )}
          <label className="check"><input type="checkbox" checked={figures.border} onChange={(e) => change({ figures: { border: e.target.checked } })} /> {t('A thin line around pictures')}</label>
          <div><Button size="sm" onClick={() => change({ figures: null })}><RotateCcw size={14} /> {t('Back to the preset’s figures')}</Button></div>
        </fieldset>
        {error && <p className="form-error" role="alert">{error}</p>}
      </div>
    </SidePanel>
  );
}
