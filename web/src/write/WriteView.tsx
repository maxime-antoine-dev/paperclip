// Redact mode (lot 4): the project as a piece of writing. On the left, the capsules in
// board order, grouped by section; on the right, the running text, one block per capsule.
// Both are the board: typing changes a capsule's text, moving a block moves its capsule.
// Drafts and checks from your AI arrive as suggestions on the blocks, to accept or reject.
// Its owner publishes it from here (lot 9).

import { useContext, useMemo, useRef, useState, type DragEvent } from 'react';
import { useNavigate } from 'react-router';
import { BookOpen, Download, FileText, Globe, LayoutGrid, Printer, Settings2, Sparkles, Square } from 'lucide-react';
import type { Board } from '@paperclip/core/model';
import type { Op } from '@paperclip/core/ops';
import { BUILT_IN_PROMPTS, fillPrompt, promptVariables, type PromptScope, type PromptTarget } from '@paperclip/core/prompts';
import { assemblePiece, presetOf, CITATION_STYLES, type CiteSource, type ExportFormat, type Piece } from '@paperclip/core/writing';
import { Button, Menu, MenuItem, Spinner, StatusSwatch, useToast } from '../components/ui.tsx';
import { ChartSourcesContext } from '../charts/ChartThumb.tsx';
import { ApiError, errorText } from '../server/client.ts';
import type { AnySource } from '../server/library.ts';
import { usePublication } from '../server/publishing.ts';
import { runWrite, usePrompts } from '../server/writing.ts';
import { Block, type PromptChoice, type Suggestion } from './Block.tsx';
import { downloadPiece, exportedPiece, loadFigures, type ExportContext, type Figure } from './export.ts';
import { MarkdownLine } from './Markdown.tsx';
import { CAPSULE_DRAG, isCapsuleDrag } from './moves.ts';
import { PrintPiece } from './PrintPiece.tsx';
import { PromptsDialog } from './PromptsDialog.tsx';
import { publishedCharts } from './publish.ts';
import { PublishDialog } from './PublishDialog.tsx';
import { WritingSettingsDialog } from './WritingSettingsDialog.tsx';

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
   * Publishing (lot 9): `publishing` when it is on, `member` when you are signed in and not
   * on a share link (you see whether the piece is published), `owner` publishes. The board's
   * version and its unsaved changes say whether the piece can be drawn for publishing yet.
   */
  publishing: boolean;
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
};

const FORMAT_LABEL: Record<ExportFormat, string> = { docx: 'Word (.docx)', pdf: 'PDF (print)', md: 'Markdown' };
const FORMAT_ICON: Record<ExportFormat, typeof FileText> = { docx: FileText, pdf: Printer, md: Download };

export function WriteView({ board, title, projectId, share, canEdit, canAsk, publishing, member, owner, boardVersion, pending: unsaved, dispatch, sources, onOpen, onChat, onBoard }: Props) {
  const toast = useToast();
  const navigate = useNavigate();
  const chartSources = useContext(ChartSourcesContext);
  const viaOf = (id: string) => chartSources?.via(id) ?? { projectId, share };
  const [suggested, setSuggested] = useState<Map<string, Suggestion>>(new Map());
  const [running, setRunning] = useState<null | { name: string; done: number; total: number }>(null);
  const [dialog, setDialog] = useState<null | 'prompts' | 'settings' | 'publish'>(null);
  const [exporting, setExporting] = useState(false);
  const [printing, setPrinting] = useState<null | { piece: Piece; figures: Map<string, Figure> }>(null);
  const [drop, setDropState] = useState<{ topic: string; before: string | null } | null>(null);
  // Also in a ref: a drop can come before the render of the last dragover.
  const dropAt = useRef<{ topic: string; before: string | null } | null>(null);
  const setDrop = (d: { topic: string; before: string | null } | null) => { dropAt.current = d; setDropState(d); };
  const abort = useRef<AbortController | null>(null);

  const cites = useMemo(() => new Map<string, CiteSource>([...sources].map(([id, s]) => [id, s])), [sources]);
  const piece = useMemo(() => assemblePiece(board, cites, { all: true }), [board, cites]);
  const preset = presetOf(piece.writing.preset);
  const custom = usePrompts(projectId, canAsk);
  // Asked even with publishing off, so an owner can still take a published piece down.
  const publication = usePublication(projectId, share, member);
  const live = Boolean(publication.data?.publication?.live);
  const choices = useMemo<Choice[]>(() => [
    ...BUILT_IN_PROMPTS,
    ...(custom.data ?? []).map((p) => ({ id: p.id, name: p.name, help: p.mine ? 'Your prompt' : `Shared by ${p.owner.name}`, scope: p.scope, answers: p.answers, body: p.body })),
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
      ? piece.sections.filter((s) => s.blocks.length).map((s) => ({ topic: s.topic.id, title: s.topic.title }))
      : target.kind === 'topic' ? [{ topic: target.topicId, title: '' }] : [{ block: target.capsuleId, title: '' }];
    if (!targets.length) { toast('The piece has no capsules yet: put some in its sections.'); return; }
    const ctrl = new AbortController();
    abort.current = ctrl;
    let got = 0;
    const notes: string[] = [];
    const problems: string[] = [];
    try {
      for (const [i, t] of targets.entries()) {
        if (ctrl.signal.aborted) break;
        setRunning({ name: p.name, done: i, total: targets.length });
        try {
          const r = await runWrite(projectId, { prompt: p.id, target: 'block' in t ? { block: t.block } : { topic: t.topic } }, ctrl.signal);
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
            toast(errorText(e), { label: 'Settings', run: () => navigate('/settings') });
            return;
          }
          problems.push(`${t.title ? `${t.title}: ` : ''}${errorText(e)}`);
        }
      }
    } finally {
      setRunning(null);
      abort.current = null;
    }
    if (ctrl.signal.aborted) toast(`Stopped. ${got ? `${got} suggestion${got > 1 ? 's' : ''} to review.` : ''}`);
    else if (problems.length) toast(problems.length === 1 ? problems[0] : `${problems.length} sections failed. ${problems[0]}`);
    else if (got) toast(`${got} suggestion${got > 1 ? 's' : ''} to review${notes[0] ? `. ${notes[0]}` : '.'}`);
    else toast(p.answers === 'check' ? 'Nothing to check: every claim looks backed.' : 'The AI suggested nothing.');
  }

  function acceptAll() {
    for (const [id, s] of suggested) {
      const err = dispatch({ op: 'updateCapsule', id, patch: s.kind === 'text' ? { text: s.value } : { check: s.value } });
      if (err) { toast(err); return; }
    }
    setSuggested(new Map());
  }

  const exportContext = (): ExportContext => ({ board, title, cites, sources, projectId, share, via: (id) => viaOf(id) });

  async function exportAs(format: ExportFormat) {
    setExporting(true);
    const ctx = exportContext();
    try {
      if (format === 'pdf') {
        const p = exportedPiece(ctx);
        setPrinting({ piece: p, figures: await loadFigures(p, ctx) });
      } else await downloadPiece(format, ctx);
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
      {piece.unsorted} capsule{piece.unsorted > 1 ? 's are' : ' is'} in Unsorted, not in the piece. <Button size="sm" variant="ghost" onClick={onBoard}>Sort on the board</Button>
    </p>
  );
  const scrollTo = (id: string) => document.querySelector(`[data-capsule="${id}"]`)?.scrollIntoView({ behavior: 'smooth', block: 'center' });
  const target = piece.writing.length;

  return (
    <div className="write" onDragEnd={() => setDrop(null)}>
      <aside className="write__outline" aria-label="The capsules, in order">
        <p className="write__total">
          <span><strong>{piece.words.toLocaleString()}</strong> words{target ? ` of ${target.toLocaleString()}` : ''}</span>
          {target ? <span className="write__meter" aria-hidden="true"><span style={{ width: `${Math.min(100, (piece.words / target) * 100)}%` }} /></span> : null}
        </p>
        {piece.sections.map((s) => (
          <section key={s.topic.id} className="outline__section" onDragOver={(e) => dragOver(e, s.topic.id, null)} onDrop={dropped}>
            <h3 className="outline__topic">
              <button type="button" onClick={() => document.getElementById(`sec-${s.topic.id}`)?.scrollIntoView({ behavior: 'smooth' })}>
                {s.number ? `${s.number}. ` : ''}{s.topic.title}
              </button>
              <span>{s.words ? `${s.words}` : ''}</span>
            </h3>
            <ol>
              {s.blocks.map((b, i) => (
                <li key={b.capsule.id} className={`outline__item${drop?.before === b.capsule.id ? ' is-drop' : ''}`} draggable={canEdit}
                  onDragStart={(e) => { e.dataTransfer.setData(CAPSULE_DRAG, b.capsule.id); e.dataTransfer.effectAllowed = 'move'; }}
                  onDragOver={(e) => onBlockDragOver(e, s.topic.id, b.capsule.id, s.blocks[i + 1]?.capsule.id ?? null)}>
                  <button type="button" onClick={() => scrollTo(b.capsule.id)}>
                    <StatusSwatch status={b.capsule.status} />
                    <span className="outline__title">{b.capsule.title}</span>
                    <span className="outline__words">{b.words || (b.figure ? '' : '–')}</span>
                  </button>
                </li>
              ))}
            </ol>
          </section>
        ))}
        {unsorted}
      </aside>

      <div className="write__main">
        <div className="write__bar">
          {running ? (
            <span className="sync"><Spinner label="Asking your AI" /> {running.name}{running.total > 1 ? `: section ${running.done + 1} of ${running.total}` : ''}…
              <Button size="sm" variant="ghost" onClick={() => abort.current?.abort()}><Square size={12} /> Stop</Button>
            </span>
          ) : pending > 0 ? (
            <span className="sync">{pending} suggestion{pending > 1 ? 's' : ''} to review
              <Button size="sm" onClick={acceptAll}>Accept all</Button>
              <Button size="sm" variant="ghost" onClick={() => setSuggested(new Map())}>Reject all</Button>
            </span>
          ) : <span className="muted hide-sm">{preset.label} · {CITATION_STYLES.find((c) => c.id === piece.writing.citations)?.label.toLowerCase()}</span>}
          <div className="grow" />
          {canAsk && (
            <Menu label="Ask your AI about the whole piece" icon={<Sparkles size={16} />} text="AI" disabled={Boolean(running)}>
              {(close) => offered('piece').map((p) => (
                <MenuItem key={p.id} onClick={() => { close(); void run(p, { kind: 'piece' }); }}>
                  <span className="menu__two"><strong>{p.name}</strong><span>{p.answers === 'chat' ? 'In the chat. ' : 'Section by section. '}{p.help}</span></span>
                </MenuItem>
              ))}
            </Menu>
          )}
          {canAsk && <Button onClick={() => setDialog('prompts')} title="Built-in prompts and your own"><BookOpen size={16} /> <span className="hide-sm">Prompts</span></Button>}
          {canEdit && <Button onClick={() => setDialog('settings')} title="Preset, citations, style and length"><Settings2 size={16} /> <span className="hide-sm">Settings</span></Button>}
          <Menu label="Export the piece" icon={exporting ? <Spinner label="Exporting" /> : <Download size={16} />} text="Export" disabled={exporting}>
            {(close) => preset.export.formats.map((f) => {
              const Icon = FORMAT_ICON[f];
              return <MenuItem key={f} onClick={() => { close(); void exportAs(f); }}><Icon size={16} /> {FORMAT_LABEL[f]}</MenuItem>;
            })}
          </Menu>
          {member && ((publishing && owner) || live) && (
            <Button variant={live ? 'default' : 'primary'} onClick={() => { setDialog('publish'); void publication.refetch(); }} title={live ? 'Where it is published' : 'Publish the piece at a public address'}>
              <Globe size={16} /> <span className="hide-sm">{live ? (publication.data?.publication?.stale && owner ? 'Published · changed' : 'Published') : 'Publish'}</span>
            </Button>
          )}
          <Button className="show-sm" onClick={onBoard} title="Back to the board"><LayoutGrid size={16} /></Button>
        </div>

        <article className="piece" lang="">
          <h1 className="piece__title">{title}</h1>
          {/* The outline is hidden on narrow screens: the reminder shows here instead. */}
          <div className="write__narrow">{unsorted}</div>
          {!piece.sections.length && (
            <p className="block__empty">This board has no sections yet. Add topics on the board: each one is a section of the piece.</p>
          )}
          {piece.sections.map((s) => (
            <section key={s.topic.id} id={`sec-${s.topic.id}`} className="piece__section"
              onDragOver={(e) => dragOver(e, s.topic.id, null)} onDrop={dropped}>
              <div className="piece__head">
                <h2>{s.number ? `${s.number}. ` : ''}{s.topic.title}</h2>
                <span className="muted">{s.words ? `${s.words} words` : ''}{preset.export.script && s.words ? ` · ${s.minutes} min` : ''}</span>
                {offered('topic').length > 0 && s.blocks.length > 0 && (
                  <Menu label={`Ask your AI about “${s.topic.title}”`} icon={<Sparkles size={15} />} disabled={Boolean(running)}>
                    {(close) => offered('topic').map((p) => (
                      <MenuItem key={p.id} onClick={() => { close(); void run(p, { kind: 'topic', topicId: s.topic.id }); }}>
                        <span className="menu__two"><strong>{p.name}</strong><span>{p.help}</span></span>
                      </MenuItem>
                    ))}
                  </Menu>
                )}
              </div>
              {s.topic.blurb && <p className="piece__blurb">{s.topic.blurb}</p>}
              {!s.blocks.length && <p className="block__empty">No capsules in this section yet.</p>}
              {s.blocks.map((b, i) => (
                <Block key={b.capsule.id} block={b} board={board} notes={piece.notes} projectId={projectId} share={share} canEdit={canEdit}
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
              <h2>Notes</h2>
              <ol>{piece.notes.map((n, i) => <li key={i}><MarkdownLine text={n} /></li>)}</ol>
            </section>
          )}
          {piece.references.length > 0 && (
            <section className="piece__end">
              <h2>References</h2>
              <ul className="piece__refs">{piece.references.map((r, i) => <li key={i}><MarkdownLine text={r} /></li>)}</ul>
            </section>
          )}
        </article>
      </div>

      {canAsk && <PromptsDialog open={dialog === 'prompts'} onClose={() => setDialog(null)} projectId={projectId} canShare={canEdit} builtIn={BUILT_IN_PROMPTS} custom={custom.data ?? []} />}
      {printing && <PrintPiece piece={printing.piece} title={title} figures={printing.figures} onDone={() => setPrinting(null)} />}
      {member && (
        <PublishDialog open={dialog === 'publish'} onClose={() => setDialog(null)} projectId={projectId} owner={owner} status={publication.data}
          checking={publication.isFetching} boardVersion={boardVersion} pending={unsaved}
          charts={() => { const ctx = exportContext(); return publishedCharts(exportedPiece(ctx), ctx); }} />
      )}
      {canEdit && <WritingSettingsDialog open={dialog === 'settings'} onClose={() => setDialog(null)} writing={piece.writing} dispatch={dispatch} />}
    </div>
  );
}
