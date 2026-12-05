// Redact mode (lot 4): the project as a piece of writing. On the left, the capsules in
// board order, grouped by section; on the right, the running text, one block per capsule.
// Both are the board: typing changes a capsule's text, moving a block moves its capsule.
// Drafts and checks from your AI arrive as suggestions on the blocks, to accept or reject.
// Its owner publishes it from here (lot 9).

import { useContext, useEffect, useMemo, useRef, useState, type DragEvent } from 'react';
import { createPortal } from 'react-dom';
import { useNavigate } from 'react-router';
import { BookOpen, CircleStop, Download, Eye, EyeOff, FileText, Globe, LayoutGrid, Link2, MoreHorizontal, Printer, Settings2, Sparkles, Type } from 'lucide-react';
import { layoutOf } from '@paperclip/core/layout';
import type { Board } from '@paperclip/core/model';
import type { Op } from '@paperclip/core/ops';
import { BUILT_IN_PROMPTS, fillPrompt, promptVariables, type PromptScope, type PromptTarget } from '@paperclip/core/prompts';
import { assemblePiece, figureNumbers, numberedCaption, pieceTerms, presetOf, CITATION_STYLES, type CiteSource, type ExportFormat, type Piece, type PieceCheck } from '@paperclip/core/writing';
import { Button, Menu, MenuItem, MenuSeparator, Spinner, StatusSwatch, useToast } from '../components/ui.tsx';
import { lang, t, tn } from '../lib/i18n.ts';
import { ChartSourcesContext } from '../charts/ChartThumb.tsx';
import { ApiError, errorText } from '../server/client.ts';
import type { AnySource } from '../server/library.ts';
import { usePublication } from '../server/publishing.ts';
import { runWrite, usePrompts } from '../server/writing.ts';
import { Block, type PromptChoice, type Suggestion, type XrefTarget } from './Block.tsx';
import { DocLayoutContext, docProps } from './doc-style.tsx';
import { LayoutPanel } from './LayoutPanel.tsx';
import { downloadPiece, exportedPiece, loadFigures, type ExportContext, type Figure, type FigureCache } from './export.ts';
import { MarkdownBlocks, MarkdownLine } from './Markdown.tsx';
import { CAPSULE_DRAG, isCapsuleDrag } from './moves.ts';
import { PreviewPiece } from './PreviewPiece.tsx';
import { PromptsDialog } from './PromptsDialog.tsx';
import { publishedCharts } from './publish.ts';
import { PublishDialog } from './PublishDialog.tsx';
import { WritingSettingsPanel } from './WritingSettingsPanel.tsx';

/** What the piece's checks found (lot 36), in the interface's language. */
function checkText(c: PieceCheck): string {
  const v = { ref: c.ref ?? '', title: c.title ?? '' };
  switch (c.code) {
    case 'fig-nothing': return t('{ref} points to no capsule: it reads “Figure ??”.', v);
    case 'fig-no-figure': return t('{ref} points to “{title}”, which has no picture or chart in the piece.', v);
    case 'sec-nothing': return t('{ref} points to no section: it reads “Section ??”.', v);
    case 'sec-hidden': return t('{ref} points to “{title}”, whose heading is hidden.', v);
    case 'sec-empty': return t('{ref} points to “{title}”, which has nothing written yet.', v);
    case 'numbering': return t('The text refers to figures by number, but their captions are not numbered: turn on numbering in the layout’s figures.');
    case 'flow': return t('No link to the block before: write a connector on the capsule, or open the text with a linking word.');
  }
}

export type Choice = PromptChoice & { scope: PromptScope[]; body: string };

type Props = {
  board: Board;
  title: string;
  projectId: string;
  share: string | null;
  canEdit: boolean;
  /** Signed in, a member, on a project you can edit: the AI is offered. */
  canAsk: boolean;
  /**
   * Publishing (lot 9): `member` when you are signed in and not on a share link (you see
   * whether the piece is published), `owner` publishes (for friends at least, lot 5). The
   * board's version and its unsaved changes say whether the piece can be drawn yet.
   */
  member: boolean;
  owner: boolean;
  boardVersion: number;
  pending: number;
  dispatch: (op: Op) => string | null;
  sources: Map<string, AnySource>;
  onOpen: (capsuleId: string) => void;
  /** Opens the project chat with a message ready to send (an outline prompt). */
  onChat: (text: string) => void;
  onBoard: () => void;
  /** Where the toolbar keeps room for Write mode's own actions (lot 11). */
  slot?: HTMLElement | null;
};

const FORMAT_LABEL: Record<ExportFormat, string> = { docx: 'Word (.docx)', pdf: t('PDF (print)'), md: 'Markdown' };
const FORMAT_ICON: Record<ExportFormat, typeof FileText> = { docx: FileText, pdf: Printer, md: Download };
/** The built-in prompts, named in the interface's language; their body, sent to the AI, stays as it is. */
const BUILT_IN = BUILT_IN_PROMPTS.map((p) => ({ ...p, name: t(p.name), help: t(p.help) }));

export function WriteView({ board, title, projectId, share, canEdit, canAsk, member, owner, boardVersion, pending: unsaved, dispatch, sources, onOpen, onChat, onBoard, slot }: Props) {
  const toast = useToast();
  const navigate = useNavigate();
  const chartSources = useContext(ChartSourcesContext);
  const viaOf = (id: string) => chartSources?.via(id) ?? { projectId, share };
  const [suggested, setSuggested] = useState<Map<string, Suggestion>>(new Map());
  const [running, setRunning] = useState<null | { name: string; done: number; total: number }>(null);
  const [dialog, setDialog] = useState<null | 'prompts' | 'settings' | 'layout' | 'publish'>(null);
  const [exporting, setExporting] = useState(false);
  // The paged preview (lot 28); `print` opens the print dialog once the pages are made (the PDF).
  const [preview, setPreview] = useState<null | { piece: Piece; figures: Map<string, Figure>; print: boolean }>(null);
  const [drop, setDropState] = useState<{ topic: string; before: string | null } | null>(null);
  // Also in a ref: a drop can come before the render of the last dragover.
  const dropAt = useRef<{ topic: string; before: string | null } | null>(null);
  const setDrop = (d: { topic: string; before: string | null } | null) => { dropAt.current = d; setDropState(d); };
  const abort = useRef<AbortController | null>(null);

  const cites = useMemo(() => new Map<string, CiteSource>([...sources].map(([id, s]) => [id, s])), [sources]);
  const piece = useMemo(() => assemblePiece(board, cites, { all: true }), [board, cites]);
  // Lot 34: the figures' numbers, as every output numbers them.
  const figureNos = useMemo(() => figureNumbers(piece), [piece]);
  // Lot 36: what a cross-reference can point to, and what the piece's checks found, by block.
  const terms = pieceTerms(piece.writing.language);
  const targets = useMemo<XrefTarget[]>(() => {
    const figureWord = layoutOf(piece.writing).figures.label || terms.figure;
    return [
      ...piece.sections.flatMap((s) => s.blocks.filter((b) => b.figure).map((b) => ({ code: `{fig:${b.capsule.id}}`, label: `${figureWord} ${figureNos.get(b.capsule.id)}: ${b.capsule.caption || b.capsule.chart?.title || b.capsule.title}` }))),
      ...piece.sections.flatMap((s) => (s.ref ? [{ code: `{sec:${s.topic.id}}`, label: s.ref === terms.quote(s.title) ? s.ref : `${s.ref}: ${s.title}` }] : [])),
    ];
  }, [piece, figureNos, terms]);
  const checksOf = useMemo(() => {
    const m = new Map<string, string[]>();
    for (const c of piece.checks) if (c.capsuleId) m.set(c.capsuleId, [...(m.get(c.capsuleId) ?? []), checkText(c)]);
    return m;
  }, [piece]);
  const pieceChecks = piece.checks.filter((c) => !c.capsuleId);
  const setTopic = (id: string, patch: { hideHeading?: boolean; newPage?: boolean }) => { const err = dispatch({ op: 'updateTopic', id, patch }); if (err) toast(err); };
  const moveSection = (id: string, before: string | null) => { const err = dispatch({ op: 'moveTopic', id, before }); if (err) toast(err); };
  const copySection = async (id: string) => {
    const code = `{sec:${id}}`;
    try { await navigator.clipboard.writeText(code); toast(t('Copied {code}: paste it in a text, it reads as the section’s number.', { code })); } catch { toast(code); }
  };
  const preset = presetOf(piece.writing.preset);
  // The document's styles (lot 26): the page shows them as they are set.
  const layout = useMemo(() => layoutOf(piece.writing), [piece.writing]);
  const custom = usePrompts(projectId, canAsk);
  // Asked whatever the server's PUBLISHING: the owner can always publish for friends (lot 5).
  const publication = usePublication(projectId, share, member);
  const live = Boolean(publication.data?.publication?.live);
  const choices = useMemo<Choice[]>(() => [
    ...BUILT_IN,
    ...(custom.data ?? []).map((p) => ({ id: p.id, name: p.name, help: p.mine ? t('Your prompt') : t('Shared by {name}', { name: p.owner.name }), scope: p.scope, answers: p.answers, body: p.body })),
  ], [custom.data]);
  const offered = (scope: PromptScope) => (canAsk ? choices.filter((p) => p.scope.includes(scope)) : []);
  const pending = suggested.size;

  const setSuggestion = (id: string, s: Suggestion | null) => setSuggested((m) => {
    const n = new Map(m);
    if (s) n.set(id, s); else n.delete(id);
    return n;
  });

  /** Runs a prompt: a chat prompt opens the chat; the others ask the AI, section by section for the piece. */
  async function run(p: Choice, target: PromptTarget) {
    if (p.answers === 'chat') {
      onChat(fillPrompt(p.body, promptVariables(board, cites, target)));
      return;
    }
    if (running) return;
    const targets = target.kind === 'piece'
      ? piece.sections.filter((s) => s.blocks.length).map((s) => ({ topic: s.topic.id, title: s.title }))
      : target.kind === 'topic' ? [{ topic: target.topicId, title: '' }] : [{ block: target.capsuleId, title: '' }];
    if (!targets.length) { toast(t('The piece has no capsules yet: put some in its sections.')); return; }
    const ctrl = new AbortController();
    abort.current = ctrl;
    let got = 0;
    const notes: string[] = [];
    const problems: string[] = [];
    try {
      for (const [i, one] of targets.entries()) {
        if (ctrl.signal.aborted) break;
        setRunning({ name: p.name, done: i, total: targets.length });
        try {
          const r = await runWrite(projectId, { prompt: p.id, target: 'block' in one ? { block: one.block } : { topic: one.topic } }, ctrl.signal);
          got += r.suggestions.length;
          if (r.note) notes.push(r.note);
          setSuggested((m) => {
            const n = new Map(m);
            for (const s of r.suggestions) n.set(s.capsuleId, { kind: r.answers, value: s.text ?? s.check ?? '', by: p.name });
            return n;
          });
        } catch (e) {
          if (ctrl.signal.aborted) break;
          // Without an AI, or with a key it refuses, no section will do better.
          if (e instanceof ApiError && ['AI_NOT_CONNECTED', 'AI_KEY_REFUSED', 'AI_KEY_UNREADABLE'].includes(e.code ?? '')) {
            toast(errorText(e), { label: t('Settings'), run: () => navigate('/settings') });
            return;
          }
          problems.push(`${one.title ? `${one.title}: ` : ''}${errorText(e)}`);
        }
      }
    } finally {
      setRunning(null);
      abort.current = null;
    }
    if (ctrl.signal.aborted) toast(got ? tn(got, 'Stopped. {n} suggestion to review.', 'Stopped. {n} suggestions to review.') : t('Stopped.'));
    else if (problems.length) toast(problems.length === 1 ? problems[0] : t('{n} sections failed. {problem}', { n: problems.length, problem: problems[0] }));
    else if (got) toast(notes[0] ? tn(got, '{n} suggestion to review. {note}', '{n} suggestions to review. {note}', { note: notes[0] }) : tn(got, '{n} suggestion to review.', '{n} suggestions to review.'));
    else toast(p.answers === 'check' ? t('Nothing to check: every claim looks backed.') : t('The AI suggested nothing.'));
  }

  function acceptAll() {
    for (const [id, s] of suggested) {
      const err = dispatch({ op: 'updateCapsule', id, patch: s.kind === 'text' ? { text: s.value } : { check: s.value } });
      if (err) { toast(err); return; }
    }
    setSuggested(new Map());
  }

  const exportContext = (): ExportContext => ({ board, title, cites, sources, projectId, share, via: (id) => viaOf(id) });

  /** The pages as the PDF prints them (lot 28), printed at once for the PDF. */
  const figureCache = useRef<FigureCache>(new Map());
  async function openPreview(print: boolean) {
    const ctx = exportContext();
    const p = exportedPiece(ctx);
    setPreview({ piece: p, figures: await loadFigures(p, ctx, figureCache.current), print });
  }
  // Lot 36: an open preview follows the board (an AI app's or someone else's change), a
  // moment after the changes stop, drawing again only the figures that changed.
  const previewOpen = preview != null;
  useEffect(() => {
    if (!previewOpen) return;
    let cancelled = false;
    const timer = window.setTimeout(() => {
      const ctx = exportContext();
      const p = exportedPiece(ctx);
      loadFigures(p, ctx, figureCache.current)
        .then((figures) => { if (!cancelled) setPreview((now) => (now ? { piece: p, figures, print: false } : now)); })
        .catch(() => undefined);
    }, 1200);
    return () => { cancelled = true; clearTimeout(timer); };
  }, [board, sources]); // eslint-disable-line react-hooks/exhaustive-deps

  async function exportAs(format: ExportFormat) {
    setExporting(true);
    const ctx = exportContext();
    try {
      if (format === 'pdf') await openPreview(true);
      else await downloadPiece(format, ctx);
    } catch (e) {
      toast(errorText(e));
    } finally {
      setExporting(false);
    }
  }

  // Dropping a block: before the block under the pointer, or at the end of a section.
  const dragOver = (e: DragEvent, topic: string, before: string | null) => {
    if (!canEdit || !isCapsuleDrag(e.dataTransfer)) return;
    e.preventDefault();
    e.stopPropagation();
    e.dataTransfer.dropEffect = 'move';
    if (dropAt.current?.topic !== topic || dropAt.current.before !== before) setDrop({ topic, before });
  };
  const onBlockDragOver = (e: DragEvent, topic: string, id: string, nextId: string | null) => {
    const r = (e.currentTarget as HTMLElement).getBoundingClientRect();
    dragOver(e, topic, e.clientY < r.top + r.height / 2 ? id : nextId);
  };
  const dropped = (e: DragEvent) => {
    const id = e.dataTransfer.getData(CAPSULE_DRAG);
    const at = dropAt.current;
    setDrop(null);
    if (!id || !at || !canEdit) return;
    e.preventDefault();
    if (at.before === id) return;
    const err = dispatch({ op: 'moveCapsule', id, topic: at.topic, before: at.before });
    if (err) toast(err);
  };

  const unsorted = piece.unsorted > 0 && (
    <p className="panel__meta write__unsorted">
      {tn(piece.unsorted, '{n} capsule is in Unsorted, not in the piece.', '{n} capsules are in Unsorted, not in the piece.')} <Button size="sm" variant="ghost" onClick={onBoard}>{t('Sort on the board')}</Button>
    </p>
  );
  const scrollTo = (id: string) => document.querySelector(`[data-capsule="${id}"]`)?.scrollIntoView({ behavior: 'smooth', block: 'center' });
  const target = piece.writing.length;

  const settingsLine = `${t(preset.label)} · ${t(CITATION_STYLES.find((c) => c.id === piece.writing.citations)?.label ?? '').toLowerCase()}`;
  const canPublish = member && (owner || live);
  const openPublish = () => { setDialog('publish'); void publication.refetch(); };
  const publishLabel = live ? (publication.data?.publication?.stale && owner ? t('Published · changed') : t('Published')) : t('Publish');
  // The toolbar's room for Write mode (lot 11), or a bar of its own when there is none.
  const actions = (
    <>
      <span className="toolbar__words num hide-sm">
        {target ? t('{n} of {target} words', { n: piece.words.toLocaleString(lang), target: target.toLocaleString(lang) }) : tn(piece.words, '{n} word', '{n} words')}
      </span>
      {canAsk && (
        <Menu label={t('Ask your AI about the whole piece')} icon={<Sparkles size={16} />} text={t('AI')} variant="ai" disabled={Boolean(running)}>
          {(close) => offered('piece').map((p) => (
            <MenuItem key={p.id} onClick={() => { close(); void run(p, { kind: 'piece' }); }}>
              <span className="menu__two"><strong>{p.name}</strong><span>{p.answers === 'chat' ? t('In the chat.') : t('Section by section.')} {p.help}</span></span>
            </MenuItem>
          ))}
        </Menu>
      )}
      {canAsk && <button type="button" className="icon-btn hide-sm" onClick={() => setDialog('prompts')} title={t('Built-in prompts and your own')} aria-label={t('Prompts')}><BookOpen size={16} /></button>}
      {canEdit && (
        <button type="button" className="icon-btn" aria-pressed={dialog === 'settings'} onClick={() => setDialog((d) => (d === 'settings' ? null : 'settings'))}
          title={t('Preset, citations, style and length')} aria-label={t('Writing settings')}><Settings2 size={16} /></button>
      )}
      {canEdit && (
        <button type="button" className="icon-btn" aria-pressed={dialog === 'layout'} onClick={() => setDialog((d) => (d === 'layout' ? null : 'layout'))}
          title={t('Fonts, sizes, colours, the page and its numbers')} aria-label={t('Layout')}><Type size={16} /></button>
      )}
      <Button className="hide-sm" variant="ghost" disabled={exporting} onClick={() => { setExporting(true); openPreview(false).catch((e) => toast(errorText(e))).finally(() => setExporting(false)); }}
        title={t('The pages as the PDF prints them')}><Eye size={16} /> {t('Preview')}</Button>
      <span className="hide-sm">
        <Menu label={t('Export the piece')} icon={exporting ? <Spinner label={t('Exporting')} /> : <Download size={16} />} text={t('Export')} disabled={exporting}>
          {(close) => preset.export.formats.map((f) => {
            const Icon = FORMAT_ICON[f];
            return <MenuItem key={f} onClick={() => { close(); void exportAs(f); }}><Icon size={16} /> {FORMAT_LABEL[f]}</MenuItem>;
          })}
        </Menu>
      </span>
      {canPublish && (
        <Button className="hide-sm" variant={live ? 'default' : 'primary'} onClick={openPublish} title={live ? t('Where it is published') : t('Publish the piece at a public address')}>
          <Globe size={16} /> {publishLabel}
        </Button>
      )}
      {/* On a phone, the prompts, the export and publishing share one menu. */}
      <span className="show-sm">
        <Menu label={t('More')} icon={exporting ? <Spinner label={t('Exporting')} /> : <MoreHorizontal size={18} />} disabled={exporting}>
          {(close) => (
            <>
              {canAsk && <MenuItem onClick={() => { close(); setDialog('prompts'); }}><BookOpen size={16} /> {t('Prompts')}</MenuItem>}
              {preset.export.formats.map((f) => {
                const Icon = FORMAT_ICON[f];
                return <MenuItem key={f} onClick={() => { close(); void exportAs(f); }}><Icon size={16} /> {t('Export as {format}', { format: FORMAT_LABEL[f] })}</MenuItem>;
              })}
              {canPublish && <MenuItem onClick={() => { close(); openPublish(); }}><Globe size={16} /> {publishLabel}</MenuItem>}
            </>
          )}
        </Menu>
      </span>
    </>
  );

  return (
    <div className="write" onDragEnd={() => setDrop(null)}>
      {slot ? createPortal(actions, slot) : <div className="write__bar">{actions}<Button className="show-sm" onClick={onBoard} title={t('Back to the board')} aria-label={t('Back to the board')}><LayoutGrid size={16} /></Button></div>}
      {(running || pending > 0) && (
        <div className="pass" role="status">
          <Sparkles size={16} className="pass__icon" aria-hidden="true" />
          {running ? (
            <>
              <span>{running.total > 1 ? t('{prompt}: section {n} of {total}', { prompt: running.name, n: running.done + 1, total: running.total }) : running.name}…</span>
              <span className="pass__bar" aria-hidden="true"><i style={{ width: `${Math.round(((running.done + 0.5) / running.total) * 100)}%` }} /></span>
              <span className="grow" />
              <Button size="sm" variant="ghost" onClick={() => abort.current?.abort()}><CircleStop size={14} /> {t('Stop')}</Button>
            </>
          ) : (
            <>
              <span>{tn(pending, '{n} suggestion to review', '{n} suggestions to review')}</span>
              <span className="grow" />
              <Button size="sm" onClick={acceptAll}>{t('Accept all')}</Button>
              <Button size="sm" variant="ghost" onClick={() => setSuggested(new Map())}>{t('Reject all')}</Button>
            </>
          )}
        </div>
      )}
      <div className="write__cols">
      <aside className="write__outline" aria-label={t('The capsules, in order')}>
        <p className="write__outline-head">{t('Outline')}</p>
        {piece.sections.map((s) => (
          <section key={s.topic.id} className="outline__section" onDragOver={(e) => dragOver(e, s.topic.id, null)} onDrop={dropped}>
            <h3 className="outline__topic">
              <button type="button" onClick={() => document.getElementById(`sec-${s.topic.id}`)?.scrollIntoView({ behavior: 'smooth' })}>
                <span className="outline__title">{s.number ? `${s.number}. ` : ''}{s.title}</span>
                <span className="outline__words num"><span aria-hidden="true">{s.words}</span><span className="visually-hidden">{tn(s.words, '{n} word', '{n} words')}</span></span>
              </button>
            </h3>
            <ol>
              {s.blocks.map((b, i) => (
                <li key={b.capsule.id} className={`outline__item${drop?.before === b.capsule.id ? ' is-drop' : ''}`} draggable={canEdit}
                  onDragStart={(e) => { e.dataTransfer.setData(CAPSULE_DRAG, b.capsule.id); e.dataTransfer.effectAllowed = 'move'; }}
                  onDragOver={(e) => onBlockDragOver(e, s.topic.id, b.capsule.id, s.blocks[i + 1]?.capsule.id ?? null)}>
                  <button type="button" onClick={() => scrollTo(b.capsule.id)}>
                    <StatusSwatch status={b.capsule.status} />
                    <span className="outline__title">{b.capsule.title}</span>
                    <span className="outline__words num">
                      <span aria-hidden="true">{b.words || (b.figure ? '' : '–')}</span>
                      {(b.words > 0 || !b.figure) && <span className="visually-hidden">{tn(b.words, '{n} word', '{n} words')}</span>}
                    </span>
                  </button>
                </li>
              ))}
            </ol>
          </section>
        ))}
        <div className="write__total">
          <p><span className="num">{tn(piece.words, '{n} word written', '{n} words written', { n: piece.words.toLocaleString(lang) })}</span>{target ? <span className="num">{t('target {n}', { n: target.toLocaleString(lang) })}</span> : null}</p>
          {target ? <span className="progress progress--accent" aria-hidden="true"><span style={{ width: `${Math.min(100, (piece.words / target) * 100)}%` }} /></span> : null}
        </div>
        {unsorted}
      </aside>

      <div className="write__desk">
        <DocLayoutContext.Provider value={layout}>
        <article className="piece piece--styled" lang={piece.writing.language}>
          <h1 className="piece__title" {...docProps(layout, 'title')}>{title}</h1>
          {/* Lot 36: the front matter, as the piece prints it. */}
          {piece.front.subtitle && <p className="piece__subtitle" {...docProps(layout, 'h2')}>{piece.front.subtitle}</p>}
          {piece.front.authors && <p className="piece__authors">{piece.front.authors}</p>}
          <p className="piece__meta">{settingsLine}</p>
          {pieceChecks.map((c, i) => <p key={i} className="block__check" role="note">{checkText(c)}</p>)}
          {piece.front.abstract.length > 0 && (
            <section className="piece__abstract" aria-label={terms.abstract}>
              <h2 {...docProps(layout, 'h1')}>{terms.abstract}</h2>
              <MarkdownBlocks blocks={piece.front.abstract} />
            </section>
          )}
          {/* The outline is hidden on narrow screens: the reminder shows here instead. */}
          <div className="write__narrow">{unsorted}</div>
          {!piece.sections.length && (
            <p className="block__empty">{t('This board has no sections yet. Add topics on the board: each one is a section of the piece.')}</p>
          )}
          {piece.sections.map((s, si) => (
            <section key={s.topic.id} id={`sec-${s.topic.id}`} className={`piece__section${s.newPage ? ' block--break' : ''}${s.hidden ? ' piece__section--hidden' : ''}`}
              data-break={s.newPage ? t('A new page starts here') : undefined}
              onDragOver={(e) => dragOver(e, s.topic.id, null)} onDrop={dropped}>
              <div className="piece__head">
                <h2 {...docProps(layout, 'h1', { margin: 0 })}>{s.number ? `${s.number}. ` : ''}{s.title}</h2>
                {s.hidden && <span className="chip" title={t('This heading is not printed: the section runs on from the one before.')}><EyeOff size={13} aria-hidden="true" /> {t('Heading hidden')}</span>}
                {canEdit && (
                  <Menu label={t('How “{title}” shows in the piece', { title: s.title })} icon={<MoreHorizontal size={15} />}>
                    {(close) => (
                      <>
                        <MenuItem pick="toggle" checked={s.hidden} onClick={() => { close(); setTopic(s.topic.id, { hideHeading: !s.hidden }); }}>{t('Hide the heading')}</MenuItem>
                        <MenuItem pick="toggle" checked={s.newPage} onClick={() => { close(); setTopic(s.topic.id, { newPage: !s.newPage }); }}>{t('Start the section on a new page')}</MenuItem>
                        {!s.hidden && <MenuItem onClick={() => { close(); void copySection(s.topic.id); }}><Link2 size={15} /> {t('Copy a reference to this section')}</MenuItem>}
                        <MenuSeparator />
                        <MenuItem disabled={si === 0} onClick={() => { close(); moveSection(s.topic.id, piece.sections[0]?.topic.id ?? null); }}>{t('Move to the start')}</MenuItem>
                        <MenuItem disabled={si === 0} onClick={() => { close(); moveSection(s.topic.id, piece.sections[si - 1].topic.id); }}>{t('Move earlier')}</MenuItem>
                        <MenuItem disabled={si === piece.sections.length - 1} onClick={() => { close(); moveSection(s.topic.id, piece.sections[si + 2]?.topic.id ?? null); }}>{t('Move later')}</MenuItem>
                        <MenuItem disabled={si === piece.sections.length - 1} onClick={() => { close(); moveSection(s.topic.id, null); }}>{t('Move to the end')}</MenuItem>
                      </>
                    )}
                  </Menu>
                )}
                <span className="muted num">{s.words ? tn(s.words, '{n} word', '{n} words') : ''}{preset.export.script && s.words ? ` · ${s.minutes} min` : ''}</span>
                {offered('topic').length > 0 && s.blocks.length > 0 && (
                  <Menu label={t('Ask your AI about “{title}”', { title: s.title })} icon={<Sparkles size={15} />} disabled={Boolean(running)}>
                    {(close) => offered('topic').map((p) => (
                      <MenuItem key={p.id} onClick={() => { close(); void run(p, { kind: 'topic', topicId: s.topic.id }); }}>
                        <span className="menu__two"><strong>{p.name}</strong><span>{p.help}</span></span>
                      </MenuItem>
                    ))}
                  </Menu>
                )}
              </div>
              {s.topic.blurb && <p className="piece__blurb">{s.topic.blurb}</p>}
              {!s.blocks.length && <p className="block__empty">{t('No capsules in this section yet.')}</p>}
              {s.blocks.map((b, i) => (
                <Block key={b.capsule.id} block={b} board={board} notes={piece.notes} projectId={projectId} share={share} canEdit={canEdit}
                  figureCaption={numberedCaption(piece, b, figureNos.get(b.capsule.id), b.figure?.kind === 'image' ? b.figure.caption : '')}
                  checks={checksOf.get(b.capsule.id) ?? []} targets={targets.filter((x) => x.code !== `{fig:${b.capsule.id}}`)}
                  dispatch={dispatch} source={b.capsule.sourceId ? sources.get(b.capsule.sourceId) : undefined}
                  via={b.capsule.sourceId ? viaOf(b.capsule.sourceId) : null}
                  suggestion={suggested.get(b.capsule.id)} onSuggestion={(x) => setSuggestion(b.capsule.id, x)}
                  prompts={offered('block')} busy={Boolean(running)}
                  onPrompt={(p) => void run(p as Choice, { kind: 'block', capsuleId: b.capsule.id })}
                  onOpen={() => onOpen(b.capsule.id)} dropBefore={drop?.before === b.capsule.id}
                  onDragOver={(e, id) => onBlockDragOver(e, s.topic.id, id, s.blocks[i + 1]?.capsule.id ?? null)} onDrop={dropped} />
              ))}
              {drop?.topic === s.topic.id && drop.before === null && <div className="block__dropline" aria-hidden="true" />}
            </section>
          ))}

          {piece.notes.length > 0 && (
            <section className="piece__end">
              <h2 {...docProps(layout, 'h1')}>{pieceTerms(piece.writing.language).notes}</h2>
              <ol>{piece.notes.map((n, i) => <li key={i} {...docProps(layout, 'note')}><MarkdownLine text={n} /></li>)}</ol>
            </section>
          )}
          {piece.references.length > 0 && (
            <section className="piece__end">
              <h2 {...docProps(layout, 'h1')}>{pieceTerms(piece.writing.language).references}</h2>
              <ul className="piece__refs">{piece.references.map((r, i) => <li key={i} {...docProps(layout, 'references')}><MarkdownLine text={r} /></li>)}</ul>
            </section>
          )}
        </article>
        </DocLayoutContext.Provider>
      </div>
      {canEdit && <WritingSettingsPanel open={dialog === 'settings'} onClose={() => setDialog(null)} writing={piece.writing} dispatch={dispatch} />}
      {canEdit && <LayoutPanel open={dialog === 'layout'} onClose={() => setDialog(null)} layout={layout} dispatch={dispatch} />}
      </div>

      {canAsk && <PromptsDialog open={dialog === 'prompts'} onClose={() => setDialog(null)} projectId={projectId} canShare={canEdit} builtIn={BUILT_IN} custom={custom.data ?? []} />}
      {preview && <PreviewPiece piece={preview.piece} title={title} figures={preview.figures} print={preview.print} onClose={() => setPreview(null)} />}
      {member && (
        <PublishDialog open={dialog === 'publish'} onClose={() => setDialog(null)} projectId={projectId} status={publication.data}
          checking={publication.isFetching} boardVersion={boardVersion} pending={unsaved}
          charts={() => { const ctx = exportContext(); return publishedCharts(exportedPiece(ctx), ctx); }} />
      )}
    </div>
  );
}
