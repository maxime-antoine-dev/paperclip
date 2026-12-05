// One block of the piece (lot 4): a capsule's picture or chart, then its written text. The
// text is edited in place and saved as the capsule's `text` a moment after typing stops,
// and when the block is left. A suggestion from the AI shows under it, to accept or reject.

import { useContext, useEffect, useLayoutEffect, useRef, useState, type DragEvent, type RefObject } from 'react';
import { ArrowDown, ArrowUp, Check, CornerDownRight, ExternalLink, Frame, GripVertical, Link2, MessageSquare, Scissors, Sparkles, Superscript, X } from 'lucide-react';
import { parseMarkdown, plainText } from '@paperclip/core/markdown';
import { LIMITS, KINDS, newId, type Board } from '@paperclip/core/model';
import type { Op } from '@paperclip/core/ops';
import { figureCss, figureDisplay, layoutOf, type CapsuleDisplay } from '@paperclip/core/layout';
import type { PieceBlock } from '@paperclip/core/writing';
import { announce, Avatar, Button, IconButton, KindBadge, Mark, Menu, MenuItem, useToast } from '../components/ui.tsx';
import { CitedChart } from '../charts/CitedChart.tsx';
import { t, tn } from '../lib/i18n.ts';
import type { Via } from '../charts/dataset.ts';
import { imageUrl } from '../lib/sync.ts';
import type { AnySource } from '../server/library.ts';
import { MarkdownBlocks, MarkdownLine } from './Markdown.tsx';
import { DocLayoutContext, reactStyle, useDocProps } from './doc-style.tsx';
import { CAPSULE_DRAG, moveBy } from './moves.ts';
import { movedText } from '../board/Board.tsx';
import { hereLabel, useCapsuleMarks } from '../board/marks.ts';

export type Suggestion = { kind: 'text' | 'check'; value: string; by: string };
export type PromptChoice = { id: string; name: string; help: string; answers: 'text' | 'check' | 'chat' };

const KIND_LABEL: Record<string, string> = Object.fromEntries(KINDS.map((k) => [k.id, t(k.label)]));
/** A pause this long in typing saves the text. */
const SAVE_AFTER_MS = 900;

/** How the block is cited, as the export will show it. */
function citeLine(block: PieceBlock, notes: string[]): string {
  const { cite } = block;
  if (!cite) return '';
  if ('note' in cite) return t('Note {n}: {note}', { n: cite.note, note: notes[cite.note - 1] ?? '' });
  return t('Cited as {mark}', { mark: cite.mark });
}

/** The block last moved with its buttons, whose button takes the focus once it is drawn again. */
const moved = { id: '', dir: 0 };

type Props = {
  block: PieceBlock;
  board: Board;
  notes: string[];
  projectId: string;
  share: string | null;
  canEdit: boolean;
  dispatch: (op: Op) => string | null;
  source: AnySource | undefined;
  via: Via;
  suggestion: Suggestion | undefined;
  onSuggestion: (s: Suggestion | null) => void;
  prompts: PromptChoice[];
  onPrompt: (p: PromptChoice) => void;
  busy: boolean;
  onOpen: () => void;
  dropBefore: boolean;
  onDragOver: (e: DragEvent, id: string) => void;
  onDrop: (e: DragEvent) => void;
  /** Lot 34: its figure's caption as the piece prints it, "Figure 2." first when the layout numbers figures. */
  figureCaption: string;
  /** Lot 36: what the piece's checks found on this block. */
  checks: string[];
  /** Lot 36: what a cross-reference can point to: the piece's figures and sections, named. */
  targets: XrefTarget[];
};

/** Something a cross-reference points to (lot 36): `{fig:<id>}` or `{sec:<id>}`, and how it reads. */
export type XrefTarget = { code: string; label: string };

export function Block({ block, board, notes, projectId, share, canEdit, dispatch, source, via, suggestion, onSuggestion, prompts, onPrompt, busy, onOpen, dropBefore, onDragOver, onDrop, figureCaption, checks, targets }: Props) {
  // Lot 5: open comments on its capsule, and who else has it open.
  const marks = useCapsuleMarks();
  const toast = useToast();
  const captionStyle = useDocProps('caption');
  const layout = useContext(DocLayoutContext);
  const c = block.capsule;
  // Lot 34: where its figure sits, from the layout and the capsule's own display.
  const shown = figureDisplay(layout ?? layoutOf({}), c.display);
  const frame = { className: `block__figure${shown.border ? ' block__figure--border' : ''}${shown.wrap ? ' block__figure--wrap' : ''}`, style: reactStyle(figureCss(shown)) };
  const caption = figureCaption ? <figcaption className="block__caption" {...captionStyle}><MarkdownLine text={figureCaption} /></figcaption> : null;
  const comments = marks.comments.get(c.id) ?? 0;
  const here = marks.here.get(c.id) ?? [];
  const editor = useRef<HTMLTextAreaElement>(null);
  const reset = useRef<((text: string) => void) | null>(null);
  const root = useRef<HTMLDivElement>(null);
  const change = (op: Op) => { const err = dispatch(op); if (err) toast(err); return !err; };
  // Lot 34: the capsule's own display, a setting at a time; one that is back to the layout's goes.
  const setDisplay = (over: CapsuleDisplay) => {
    const next = { ...c.display, ...over };
    for (const k of Object.keys(next) as (keyof CapsuleDisplay)[]) if (next[k] === undefined || next[k] === false) delete next[k];
    change({ op: 'updateCapsule', id: c.id, patch: { display: Object.keys(next).length ? next : null } });
  };

  function split() {
    const el = editor.current;
    const value = el?.value ?? '';
    const at = el?.selectionStart ?? 0;
    const first = value.slice(0, at).trimEnd();
    const second = value.slice(at).trimStart();
    if (!first || !second) { toast(t('Put the cursor inside the text, where the block should split.')); return; }
    const list = board.capsules.filter((x) => x.topic === c.topic).sort((a, b) => a.order - b.order);
    const next = list[list.findIndex((x) => x.id === c.id) + 1]?.id ?? null;
    const words = plainText(parseMarkdown(second)).replace(/\s+/g, ' ').trim();
    const title = words.length > 60 ? `${words.slice(0, 59).trimEnd()}…` : words || `${c.title} (2)`;
    // The editor holds the first half now, so leaving it does not save the whole text back.
    reset.current?.(first);
    // The second half is a capsule of its own: the same kind, status, topic and source.
    if (!change({ op: 'updateCapsule', id: c.id, patch: { text: first } })) return;
    change({
      op: 'addCapsule',
      capsule: {
        id: newId('c'), title, type: c.type, status: c.status, topic: c.topic, before: next, text: second,
        ...(c.sourceId ? { sourceId: c.sourceId } : {}), ...(c.locator ? { locator: c.locator } : {}), source: c.source, link: c.link,
      },
    });
  }

  function accept(edit: boolean) {
    if (!suggestion) return;
    const ok = change({ op: 'updateCapsule', id: c.id, patch: suggestion.kind === 'text' ? { text: suggestion.value } : { check: suggestion.value } });
    if (!ok) return;
    onSuggestion(null);
    if (edit) setTimeout(() => editor.current?.focus(), 0);
  }

  // Moved into another section, the block is drawn anew there: its button gets the focus back
  // (lot 13), and where it went is read out.
  const move = (dir: -1 | 1) => {
    const op = moveBy(board, c.id, dir);
    if (!op || op.op !== 'moveCapsule') return;
    const said = movedText(board, op);
    moved.id = c.id;
    moved.dir = dir;
    if (change(op)) announce(said); else moved.id = '';
  };
  useEffect(() => {
    if (moved.id !== c.id) return;
    moved.id = '';
    const button = root.current?.querySelector<HTMLElement>(`[data-move="${moved.dir}"]`);
    if (button && document.activeElement !== button) button.focus();
  });
  const img = block.figure?.kind === 'image' ? imageUrl(c.image, projectId, share) : null;
  // Lot 36: a cross-reference to paste into another block's text.
  const copyRef = async (code: string) => {
    try { await navigator.clipboard.writeText(code); toast(t('Copied {code}: paste it in a text, it reads as the figure’s number.', { code })); } catch { toast(code); }
  };
  const cite = citeLine(block, notes);

  return (
    <div ref={root} className={`block${dropBefore ? ' block--drop' : ''}${suggestion ? ' block--suggested' : ''}${c.display?.breakBefore ? ' block--break' : ''}`} data-capsule={c.id}
      data-break={c.display?.breakBefore ? t('A new page starts here') : undefined}
      onDragOver={(e) => onDragOver(e, c.id)} onDrop={onDrop}>
      {canEdit && (
        <div className="block__handle" draggable title={t('Drag to move the block, and its capsule')}
          onDragStart={(e) => {
            e.dataTransfer.setData(CAPSULE_DRAG, c.id);
            e.dataTransfer.effectAllowed = 'move';
            if (root.current) e.dataTransfer.setDragImage(root.current, 16, 16);
          }}>
          <GripVertical size={16} aria-hidden="true" />
        </div>
      )}
      <div className="block__body">
        <div className="block__label">
          <KindBadge kind={c.type} />
          <button type="button" className="block__title" onClick={onOpen} title={t('Open “{title}”', { title: c.title })}>{c.title}</button>
          {c.check && <Mark kind="check" bare title={t('To check: {check}', { check: c.check })} />}
          {comments > 0 && (
            <button type="button" className="block__comments" onClick={onOpen} title={tn(comments, '{n} open comment: open the capsule', '{n} open comments: open the capsule')}>
              <MessageSquare size={13} /> {comments}
            </button>
          )}
          {here.length > 0 && <span className="avatars block__here" title={hereLabel(here)}>{here.slice(0, 3).map((n) => <Avatar key={n} name={n} size={18} />)}</span>}
          <span className="block__words">{block.words ? tn(block.words, '{n} word', '{n} words') : ''}</span>
        </div>
        {/* Lot 36: how it follows from the block before, a note for the writer, never printed. */}
        {c.connector && <p className="block__connector"><CornerDownRight size={13} aria-hidden="true" /> <span className="visually-hidden">{t('Connector:')} </span>{c.connector}</p>}
        {checks.map((m, i) => <p key={i} className="block__check" role="note"><Mark kind="check" bare /> {m}</p>)}

        {block.figure?.kind === 'chart' && c.chart && (
          <figure {...frame}>
            {shown.caption === 'above' && caption}
            <CitedChart chart={c.chart} source={source} via={via} canEdit={canEdit} downloads={false} />
            {shown.caption !== 'above' && caption}
          </figure>
        )}
        {img && (
          <figure {...frame}>
            {shown.caption === 'above' && caption}
            <img src={img} alt={c.title} loading="lazy" />
            {shown.caption !== 'above' && caption}
          </figure>
        )}

        {canEdit
          ? <TextEditor capsuleId={c.id} text={c.text ?? ''} editor={editor} reset={reset} dispatch={change} targets={targets}
            placeholder={block.figure ? t('A sentence about this figure, or nothing.') : c.detail ? t('Not written yet. {kind}: {detail}', { kind: KIND_LABEL[c.type] ?? '', detail: c.detail.replace(/\s+/g, ' ').slice(0, 140) }) : t('Not written yet. {kind}', { kind: KIND_LABEL[c.type] ?? '' })} />
          : block.blocks.length
            ? <div className="block__text block__text--read"><MarkdownBlocks blocks={block.blocks}
              after={block.cite ? ('note' in block.cite ? <sup className="block__note">{block.cite.note}</sup> : <span className="block__mark"> <MarkdownLine text={block.cite.mark} /></span>) : null} /></div>
            : !block.figure && <p className="block__empty">{t('Not written yet.')}</p>}
        {canEdit && cite && <p className="block__cite"><MarkdownLine text={cite} /></p>}

        {suggestion && (
          <div className="suggestion" role="group" aria-label={t('Suggestion from {name}', { name: suggestion.by })}>
            <p className="suggestion__by"><Sparkles size={14} aria-hidden="true" /> {suggestion.kind === 'text' ? t('Suggested text ({name})', { name: suggestion.by }) : t('To check ({name})', { name: suggestion.by })}</p>
            {suggestion.kind === 'text'
              ? <div className="suggestion__text"><MarkdownBlocks blocks={parseMarkdown(suggestion.value)} /></div>
              : <p className="suggestion__text">{suggestion.value}</p>}
            <div className="row">
              <Button size="sm" variant="primary" onClick={() => accept(false)}><Check size={14} /> {t('Accept')}</Button>
              {suggestion.kind === 'text' && <Button size="sm" onClick={() => accept(true)}>{t('Accept and edit')}</Button>}
              <Button size="sm" variant="ghost" onClick={() => onSuggestion(null)}><X size={14} /> {t('Reject')}</Button>
            </div>
          </div>
        )}
      </div>
      {canEdit && (
        <div className="block__actions">
          <IconButton label={t('Split the block at the cursor')} onMouseDown={(e) => e.preventDefault()} onClick={split}><Scissors size={15} /></IconButton>
          <IconButton label={t('Move up')} data-move="-1" onClick={() => move(-1)}><ArrowUp size={15} /></IconButton>
          <IconButton label={t('Move down')} data-move="1" onClick={() => move(1)}><ArrowDown size={15} /></IconButton>
          <IconButton label={t('Open the capsule')} onClick={onOpen}><ExternalLink size={15} /></IconButton>
          <Menu label={t('How this block is laid out')} icon={<Frame size={15} />}>
            {(close) => (
              <>
                {block.figure && (
                  <>
                    <p className="menu__label">{t('Figure width')}</p>
                    {[null, 100, 75, 66, 50, 33].map((w) => (
                      <MenuItem key={w ?? 'layout'} pick="one" checked={(c.display?.width ?? null) === w} onClick={() => { close(); setDisplay({ width: w ?? undefined }); }}>
                        {w === null ? t('As the layout ({n}%)', { n: layout?.figures.width ?? 100 }) : `${w}%`}
                      </MenuItem>
                    ))}
                    <p className="menu__label">{t('Figure side')}</p>
                    {([null, 'left', 'center', 'right'] as const).map((a) => (
                      <MenuItem key={a ?? 'layout'} pick="one" checked={(c.display?.align ?? null) === a} onClick={() => { close(); setDisplay({ align: a ?? undefined }); }}>
                        {a === null ? t('As the layout') : a === 'left' ? t('Left') : a === 'right' ? t('Right') : t('Centred')}
                      </MenuItem>
                    ))}
                    {/* Lot 36: the text beside a figure on a side, and a figure kept on its text's page. */}
                    <MenuItem pick="toggle" checked={shown.wrap} disabled={shown.align === 'center' && !c.display?.wrap}
                      onClick={() => { close(); setDisplay(c.display?.wrap ? { wrap: undefined } : { wrap: true, ...(shown.width > 70 ? { width: 50 } : {}) }); }}>
                      {shown.align === 'center' && !c.display?.wrap ? t('Text around it (set a side first)') : t('Text around the figure')}
                    </MenuItem>
                    <MenuItem pick="toggle" checked={Boolean(c.display?.keep)} onClick={() => { close(); setDisplay({ keep: !c.display?.keep }); }}>
                      {t('Keep with its text on one page')}
                    </MenuItem>
                    <MenuItem onClick={() => { close(); void copyRef(`{fig:${c.id}}`); }}><Link2 size={15} /> {t('Copy a reference to this figure')}</MenuItem>
                  </>
                )}
                <MenuItem pick="toggle" checked={Boolean(c.display?.breakBefore)} onClick={() => { close(); setDisplay({ breakBefore: !c.display?.breakBefore }); }}>
                  {t('Start a new page here')}
                </MenuItem>
              </>
            )}
          </Menu>
          {prompts.length > 0 && (
            <Menu label={t('Ask your AI about this block')} icon={<Sparkles size={15} />} disabled={busy}>
              {(close) => prompts.map((p) => (
                <MenuItem key={p.id} onClick={() => { close(); onPrompt(p); }}>
                  <span className="menu__two"><strong>{p.name}</strong><span>{p.help}</span></span>
                </MenuItem>
              ))}
            </Menu>
          )}
        </div>
      )}
    </div>
  );
}

/**
 * The text of a block, kept here while it is typed and saved a moment after typing stops,
 * and when it is left. Only typing saves: a block clicked into and left again never writes
 * back over a newer text from someone else. The board's copy replaces this one whenever
 * nothing typed here is waiting, except under the cursor, which it never moves; it is
 * shown when the block is left. Two people typing in one block: the last whole text wins.
 */
function TextEditor({ capsuleId, text, editor, reset, dispatch, placeholder, targets }: {
  capsuleId: string; text: string; editor: RefObject<HTMLTextAreaElement | null>; targets: XrefTarget[];
  /** Set here: replaces what the editor holds, as typed and saved (a split). */
  reset: RefObject<((text: string) => void) | null>;
  dispatch: (op: Op) => boolean; placeholder: string;
}) {
  const [draft, setDraft] = useState(text);
  const focused = useRef(false);
  const timer = useRef<number | null>(null);
  /** The board's text, the latest seen. */
  const board = useRef(text);
  /** Typed here and not saved yet. */
  const dirty = useRef(false);
  const latest = useRef(draft);
  latest.current = draft;

  useEffect(() => {
    board.current = text;
    if (!focused.current && !dirty.current) setDraft(text);
  }, [text]);

  const stopTimer = () => { if (timer.current != null) { clearTimeout(timer.current); timer.current = null; } };
  const save = (value: string) => {
    stopTimer();
    if (!dirty.current) return;
    dirty.current = false;
    if (value.trim() === board.current.trim()) return;
    dispatch({ op: 'updateCapsule', id: capsuleId, patch: { text: value } });
  };
  reset.current = (value: string) => {
    stopTimer();
    dirty.current = false;
    board.current = value;
    setDraft(value);
  };
  // Leaving the page or the view saves what was typed.
  useEffect(() => () => { save(latest.current); }, []); // eslint-disable-line react-hooks/exhaustive-deps

  useLayoutEffect(() => {
    const el = editor.current;
    if (!el) return;
    el.style.height = 'auto';
    el.style.height = `${el.scrollHeight + 2}px`;
  }, [draft, editor]);

  /**
   * A note at the foot of the page (lot 27): ^[…] around what is selected, or an empty one at
   * the cursor, which is left inside it. The button keeps the focus in the text, so nothing
   * is saved half-made.
   */
  const addNote = () => {
    const el = editor.current;
    if (!el) return;
    const { selectionStart: a, selectionEnd: b, value } = el;
    // ^[ and ] would take the text past its limit, which the save would refuse.
    if (value.length + 3 > LIMITS.text.text) return;
    const chosen = value.slice(a, b);
    const v = `${value.slice(0, a)}^[${chosen}]${value.slice(b)}`;
    setDraft(v);
    dirty.current = true;
    stopTimer();
    timer.current = window.setTimeout(() => save(v), SAVE_AFTER_MS);
    requestAnimationFrame(() => { const at = a + 2 + chosen.length; el.focus(); el.setSelectionRange(at, at); });
  };

  /** Lot 36: a cross-reference at the cursor, in place of what is selected. */
  const addRef = (code: string) => {
    const el = editor.current;
    if (!el) return;
    const { selectionStart: a, selectionEnd: b, value } = el;
    if (value.length - (b - a) + code.length > LIMITS.text.text) return;
    const v = `${value.slice(0, a)}${code}${value.slice(b)}`;
    setDraft(v);
    dirty.current = true;
    stopTimer();
    timer.current = window.setTimeout(() => save(v), SAVE_AFTER_MS);
    requestAnimationFrame(() => { const at = a + code.length; el.focus(); el.setSelectionRange(at, at); });
  };

  return (
    <div className="block__editor">
    <textarea ref={editor} className="block__text block__input" value={draft} placeholder={placeholder} maxLength={LIMITS.text.text}
      aria-label={t('The text of this block')} rows={draft || placeholder.length < 70 ? 1 : 2} spellCheck
      onFocus={() => { focused.current = true; }}
      onBlur={() => {
        focused.current = false;
        if (dirty.current) save(draft);
        else setDraft(board.current);
      }}
      onChange={(e) => {
        const v = e.target.value;
        setDraft(v);
        dirty.current = true;
        stopTimer();
        timer.current = window.setTimeout(() => save(v), SAVE_AFTER_MS);
      }} />
    <button type="button" className="block__note-btn" onMouseDown={(e) => e.preventDefault()} onClick={addNote}
      title={t('A note at the foot of the page, written ^[like this]')}>
      <Superscript size={14} aria-hidden="true" /> {t('Note')}
    </button>
    {targets.length > 0 && (
      <span className="block__ref-btn" onMouseDown={(e) => e.preventDefault()}>
        <Menu label={t('Refer to a figure or a section')} icon={<Link2 size={14} />} text={t('Reference')}>
          {(close) => targets.map((x) => (
            <MenuItem key={x.code} onClick={() => { close(); addRef(x.code); }}>{x.label}</MenuItem>
          ))}
        </Menu>
      </span>
    )}
    </div>
  );
}
