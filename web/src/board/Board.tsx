// The topics as columns side by side, their capsules as cards (lot 11), with drag and drop:
// a mouse drags a card from anywhere, a finger drags it by its kind badge (so the board still
// scrolls under a finger). On a phone one topic shows at a time, picked from a row of tabs;
// dropping a card on a tab moves it to that topic.

import { useEffect, useRef, useState, type FormEvent, type ReactNode } from 'react';
import { ArrowDown, ArrowUp, BookOpen, FilePlus, FileSpreadsheet, Flag, MessageSquare, MoreHorizontal, Pencil, Plus, Sparkles, Trash2, Upload } from 'lucide-react';
import { byOrder, INBOX, KINDS, STATUSES, type Board, type Capsule, type Topic } from '@paperclip/core/model';
import type { Op } from '@paperclip/core/ops';
import { StatusIcon } from '../components/icons.tsx';
import { ChartThumb } from '../charts/ChartThumb.tsx';
import { Avatar, Button, KindBadge, Menu, MenuItem, personOf } from '../components/ui.tsx';
import { hereLabel, useCapsuleMarks } from './marks.ts';
import { capsuleDate } from '../lib/format.ts';
import { t, tn } from '../lib/i18n.ts';

type Target = { topic: string; before: string | null };

type Props = {
  board: Board;
  canEdit: boolean;
  openId: string | null;
  matches: (c: Capsule) => boolean;
  onOpen: (id: string) => void;
  onAdd: (topicId: string) => void;
  dispatch: (op: Op) => string | null;
  /** The topic files or links are being dragged over, from outside the page. */
  dropTopic?: string | null;
  /** Opens the file picker for "Add documents" into a topic; absent when you cannot. */
  onAddDocuments?: (topicId: string) => void;
  /** Adds a topic at the end; absent when you cannot. */
  /** Adds a topic; returns its id, which the phone's tabs then show. */
  onAddTopic?: () => string | undefined;
  /** What a capsule cites, as a short line (its source's title, or the free text). */
  sourceOf?: (c: Capsule) => string;
};

export function BoardView({ board, canEdit, openId, matches, onOpen, onAdd, dispatch, dropTopic, onAddDocuments, onAddTopic, sourceOf }: Props) {
  const rootRef = useRef<HTMLDivElement>(null);
  // The topic a phone shows; a deleted one falls back to the first.
  const [picked, setPicked] = useState<string>(INBOX);
  const current = board.topics.some((x) => x.id === picked) ? picked : board.topics[0]?.id ?? INBOX;
  const [dragId, setDragId] = useState<string | null>(null);
  const [target, setTarget] = useState<Target | null>(null);
  const [editing, setEditing] = useState<string | null>(null);
  const latest = useRef({ board, dispatch, canEdit });
  latest.current = { board, dispatch, canEdit };
  const suppressClick = useRef(false);

  useEffect(() => {
    type Drag = {
      id: string; el: HTMLElement; pid: number; x0: number; y0: number; x: number; y: number;
      active: boolean; ghost?: HTMLElement; offX: number; offY: number; raf: number; target: Target | null; overTopic: HTMLElement | null;
    };
    let drag: Drag | null = null;

    const updateTarget = (x: number, y: number) => {
      if (!drag?.ghost) return;
      drag.ghost.style.transform = `translate(${x - drag.offX}px, ${y - drag.offY}px)`;
      const under = document.elementFromPoint(x, y);
      const topicEl = under?.closest<HTMLElement>('[data-topic]') ?? null;
      if (drag.overTopic && drag.overTopic !== topicEl) drag.overTopic.classList.remove('is-over');
      drag.overTopic = topicEl;
      if (!topicEl) { drag.target = null; setTarget(null); return; }
      topicEl.classList.add('is-over');
      let before: string | null = null;
      // Cards stack in a column: before the first one whose middle is below the pointer.
      for (const el of topicEl.querySelectorAll<HTMLElement>('.capsule[data-id]')) {
        if (el.dataset.id === drag.id) continue;
        const r = el.getBoundingClientRect();
        if (y < r.top + r.height / 2) { before = el.dataset.id!; break; }
      }
      const t = { topic: topicEl.dataset.topic!, before };
      if (drag.target?.topic !== t.topic || drag.target?.before !== t.before) { drag.target = t; setTarget(t); }
    };

    // Near an edge of the board, the board scrolls that way: columns sideways, cards down.
    const autoScroll = () => {
      if (!drag?.active) return;
      const box = rootRef.current?.closest<HTMLElement>('.board');
      if (box) {
        const r = box.getBoundingClientRect();
        const edge = 56;
        const speed = (d: number) => Math.ceil(d / 5);
        const dx = drag.x < r.left + edge ? -speed(r.left + edge - drag.x) : drag.x > r.right - edge ? speed(drag.x - (r.right - edge)) : 0;
        const dy = drag.y < r.top + edge ? -speed(r.top + edge - drag.y) : drag.y > r.bottom - edge ? speed(drag.y - (r.bottom - edge)) : 0;
        if (dx || dy) { box.scrollBy(dx, dy); updateTarget(drag.x, drag.y); }
      }
      drag.raf = requestAnimationFrame(autoScroll);
    };

    const start = (e: PointerEvent) => {
      if (!drag) return;
      const r = drag.el.getBoundingClientRect();
      drag.active = true;
      drag.offX = e.clientX - r.left;
      drag.offY = e.clientY - r.top;
      const ghost = drag.el.cloneNode(true) as HTMLElement;
      ghost.classList.add('capsule--ghost');
      ghost.classList.remove('is-dim', 'is-open');
      ghost.removeAttribute('aria-current');
      ghost.style.width = `${r.width}px`;
      ghost.removeAttribute('data-id');
      document.body.append(ghost);
      drag.ghost = ghost;
      document.body.classList.add('is-dragging');
      setDragId(drag.id);
      try { drag.el.setPointerCapture(e.pointerId); } catch { /* released */ }
      drag.raf = requestAnimationFrame(autoScroll);
    };

    const end = (cancel: boolean) => {
      if (!drag) return;
      cancelAnimationFrame(drag.raf);
      drag.ghost?.remove();
      drag.overTopic?.classList.remove('is-over');
      document.body.classList.remove('is-dragging');
      const { id, target: t, active } = drag;
      drag = null;
      setDragId(null);
      setTarget(null);
      if (!active || cancel || !t) return;
      latest.current.dispatch({ op: 'moveCapsule', id, topic: t.topic, before: t.before });
    };

    const onDown = (e: PointerEvent) => {
      suppressClick.current = false;
      if (!latest.current.canEdit || e.button !== 0) return;
      const cap = (e.target as HTMLElement).closest<HTMLElement>('.capsule[data-id]');
      if (!cap || !rootRef.current?.contains(cap)) return;
      const handle = (e.target as HTMLElement).closest('.kind');
      if (e.pointerType !== 'mouse' && !handle) return;
      drag = { id: cap.dataset.id!, el: cap, pid: e.pointerId, x0: e.clientX, y0: e.clientY, x: e.clientX, y: e.clientY, active: false, offX: 0, offY: 0, raf: 0, target: null, overTopic: null };
      if (e.pointerType !== 'mouse') { e.preventDefault(); start(e); updateTarget(e.clientX, e.clientY); }
    };
    const onMove = (e: PointerEvent) => {
      if (!drag || e.pointerId !== drag.pid) return;
      drag.x = e.clientX;
      drag.y = e.clientY;
      if (!drag.active) {
        if (Math.hypot(e.clientX - drag.x0, e.clientY - drag.y0) < 5) return;
        start(e);
      }
      e.preventDefault();
      updateTarget(e.clientX, e.clientY);
    };
    const onUp = (e: PointerEvent) => {
      if (!drag || e.pointerId !== drag.pid) return;
      if (drag.active) suppressClick.current = true;
      end(false);
    };
    const onCancel = (e: PointerEvent) => { if (drag && e.pointerId === drag.pid) end(true); };
    const onKey = (e: KeyboardEvent) => { if (e.key === 'Escape' && drag?.active) end(true); };

    document.addEventListener('pointerdown', onDown);
    document.addEventListener('pointermove', onMove, { passive: false });
    document.addEventListener('pointerup', onUp);
    document.addEventListener('pointercancel', onCancel);
    document.addEventListener('keydown', onKey);
    return () => {
      document.removeEventListener('pointerdown', onDown);
      document.removeEventListener('pointermove', onMove);
      document.removeEventListener('pointerup', onUp);
      document.removeEventListener('pointercancel', onCancel);
      document.removeEventListener('keydown', onKey);
      end(true);
    };
  }, []);

  const open = (id: string) => {
    if (suppressClick.current) { suppressClick.current = false; return; }
    onOpen(id);
  };

  return (
    <div className="topics" ref={rootRef}>
      <div className="topic-tabs" role="tablist" aria-label={t('Topics')}>
        {board.topics.map((x) => (
          <button key={x.id} type="button" role="tab" className="topic-tab" data-topic={x.id} aria-selected={x.id === current}
            onClick={() => setPicked(x.id)}>
            {x.title} <span className="topic-tab__n">{board.capsules.filter((c) => c.topic === x.id).length}</span>
          </button>
        ))}
        {onAddTopic && <button type="button" className="topic-tab topic-tab--add" aria-label={t('New topic')} onClick={() => { const id = onAddTopic(); if (id) setPicked(id); }}><Plus size={16} /></button>}
      </div>
      {board.topics.map((x, i) => (
        <TopicColumn key={x.id} topic={x} index={i} count={board.topics.length} current={x.id === current}
          capsules={board.capsules.filter((c) => c.topic === x.id).sort(byOrder)}
          canEdit={canEdit} openId={openId} dragId={dragId} target={target?.topic === x.id ? target : null}
          dropping={dropTopic === x.id} onAddDocuments={onAddDocuments} sourceOf={sourceOf}
          editing={editing === x.id} setEditing={(v) => setEditing(v ? x.id : null)}
          matches={matches} onOpen={open} onAdd={onAdd} dispatch={dispatch} />
      ))}
      {onAddTopic && (
        <button type="button" className="topic-new" onClick={() => onAddTopic()}><Plus size={16} /> {t('New topic')}</button>
      )}
    </div>
  );
}

function TopicColumn(props: {
  topic: Topic; index: number; count: number; current: boolean; capsules: Capsule[]; canEdit: boolean; openId: string | null;
  dragId: string | null; target: Target | null; editing: boolean; setEditing: (v: boolean) => void;
  matches: (c: Capsule) => boolean; onOpen: (id: string) => void; onAdd: (topicId: string) => void; dispatch: (op: Op) => string | null;
  dropping: boolean; onAddDocuments?: (topicId: string) => void; sourceOf?: (c: Capsule) => string;
}) {
  const { topic, capsules, canEdit, target, editing } = props;
  const isInbox = topic.id === INBOX;
  const [error, setError] = useState('');
  const marker = <span className="insert-mark" aria-hidden="true" />;

  function save(e: FormEvent<HTMLFormElement>) {
    e.preventDefault();
    const fd = new FormData(e.currentTarget);
    const err = props.dispatch({ op: 'updateTopic', id: topic.id, patch: { title: String(fd.get('title') ?? ''), blurb: String(fd.get('blurb') ?? '') } });
    if (err) setError(err); else { setError(''); props.setEditing(false); }
  }

  return (
    <section className={['topic', isInbox && 'topic--inbox', props.dropping && 'is-over', props.current && 'is-current'].filter(Boolean).join(' ')}
      data-topic={topic.id} aria-label={topic.title}>
      {editing ? (
        <form className="topic__form" onSubmit={save}>
          <label className="visually-hidden" htmlFor={`tt-${topic.id}`}>{t('Topic name')}</label>
          <input id={`tt-${topic.id}`} name="title" className="input" defaultValue={topic.title} required maxLength={160} autoFocus />
          <label className="visually-hidden" htmlFor={`tb-${topic.id}`}>{t('What this topic covers')}</label>
          <textarea id={`tb-${topic.id}`} name="blurb" className="input" rows={2} defaultValue={topic.blurb} placeholder={t('What this topic covers (optional)')} />
          {error && <p className="form-error">{error}</p>}
          <div className="row">
            <Button type="submit" size="sm" variant="primary">{t('Save')}</Button>
            <Button size="sm" onClick={() => props.setEditing(false)}>{t('Cancel')}</Button>
          </div>
        </form>
      ) : (
        <div className="topic__head">
          <h2 className="topic__title">{topic.title}</h2>
          <span className="topic__count">{capsules.length}</span>
          {canEdit && (
            <Menu label={t('Options for {topic}', { topic: topic.title })} icon={<MoreHorizontal size={16} />}>
              {(close) => (
                <>
                  <MenuItem onClick={() => { close(); props.setEditing(true); }}><Pencil size={15} /> {t('Rename')}</MenuItem>
                  <MenuItem onClick={() => { close(); props.onAdd(topic.id); }}><Plus size={15} /> {t('New capsule')}</MenuItem>
                  {props.onAddDocuments && <MenuItem onClick={() => { close(); props.onAddDocuments!(topic.id); }}><FilePlus size={15} /> {t('Add documents')}</MenuItem>}
                  {!isInbox && <MenuItem disabled={props.index <= 1} onClick={() => { close(); props.dispatch({ op: 'moveTopic', id: topic.id, dir: -1 }); }}><ArrowUp size={15} /> {t('Move earlier')}</MenuItem>}
                  {!isInbox && <MenuItem disabled={props.index >= props.count - 1} onClick={() => { close(); props.dispatch({ op: 'moveTopic', id: topic.id, dir: 1 }); }}><ArrowDown size={15} /> {t('Move later')}</MenuItem>}
                  {!isInbox && (
                    <MenuItem danger disabled={capsules.length > 0} onClick={() => { close(); props.dispatch({ op: 'deleteTopic', id: topic.id }); }}>
                      <Trash2 size={15} /> {capsules.length ? t('Empty it to delete it') : t('Delete topic')}
                    </MenuItem>
                  )}
                </>
              )}
            </Menu>
          )}
        </div>
      )}
      {topic.blurb && !editing && <p className="topic__blurb">{topic.blurb}</p>}
      <div className="capsules">
        {capsules.map((c) => (
          <CapsuleSlot key={c.id} before={target?.before === c.id ? marker : null}>
            <CapsuleCard c={c} dim={!props.matches(c)} open={props.openId === c.id} dragging={props.dragId === c.id} onOpen={props.onOpen}
              cites={props.sourceOf?.(c) ?? c.source} />
          </CapsuleSlot>
        ))}
        {target && target.before === null && marker}
        {!capsules.length && !isInbox && <span className="empty-hint">{canEdit ? t('Drop capsules, files or links here.') : t('Empty.')}</span>}
        {isInbox && (props.onAddDocuments ? (
          <div className="drop-hint">
            <Upload size={16} aria-hidden="true" />
            <span>{t('Drop files or links here.')}<br />{t('They become sources and capsules.')}</span>
            <button type="button" className="link-btn" onClick={() => props.onAddDocuments!(topic.id)}>{t('Add documents')}</button>
          </div>
        ) : !capsules.length && <span className="empty-hint">{t('Nothing to sort.')}</span>)}
      </div>
      {canEdit && <button type="button" className="topic__add" onClick={() => props.onAdd(topic.id)}><Plus size={16} /> {t('New capsule')}</button>}
    </section>
  );
}

function CapsuleSlot({ before, children }: { before: ReactNode; children: ReactNode }) {
  return <>{before}{children}</>;
}

const KIND_LABEL: Record<string, string> = Object.fromEntries(KINDS.map((k) => [k.id, k.label]));
const STATUS_LABEL: Record<string, string> = Object.fromEntries(STATUSES.map((s) => [s.id, s.label]));

/** Where a capsule's source is from: a dataset, or anything else read. */
const DATA_KINDS = new Set(['external', 'figure', 'analysis']);

export function CapsuleCard({ c, dim, open, dragging, onOpen, cites }: {
  c: Capsule; dim?: boolean; open?: boolean; dragging?: boolean; onOpen?: (id: string) => void; cites?: string;
}) {
  const marks = useCapsuleMarks();
  const comments = marks.comments.get(c.id) ?? 0;
  const here = marks.here.get(c.id) ?? [];
  const status = STATUS_LABEL[c.status];
  const flags = [
    c.check && t('to check'), c.aiRequest === 'waiting' && t('waiting for AI'), c.optional && t('optional'),
    comments && tn(comments, '{n} open comment', '{n} open comments'), here.length && hereLabel(here),
  ].filter(Boolean);
  const cite = [cites, c.locator].filter(Boolean).join(', ');
  const Cite = DATA_KINDS.has(c.type) ? FileSpreadsheet : BookOpen;
  // The first one to have it open colours the edge, as their avatar.
  const person = here.length ? personOf(here[0].toLowerCase()) : 0;
  return (
    <button type="button" data-id={c.id} data-status={c.status} data-person={person || undefined} aria-current={open || undefined}
      className={['capsule', c.chart && 'has-chart', c.optional && 'is-optional', dim && 'is-dim', open && 'is-open', dragging && 'is-dragging', person && 'is-here'].filter(Boolean).join(' ')}
      aria-label={t('{title}. {about}. Open details.', { title: c.title, about: [t(KIND_LABEL[c.type]), t(status), ...flags].join(', ') })}
      onClick={() => onOpen?.(c.id)}>
      <span className="capsule__top">
        <KindBadge kind={c.type} label />
        {c.aiRequest === 'waiting' && <span className="mark mark--ai"><Sparkles size={12} /> {t('AI')}</span>}
        <span className="grow" />
        <span className="swatch" data-status={c.status} title={t(status)}><StatusIcon status={c.status} /></span>
      </span>
      {here.length > 0 && <span className="capsule__here" title={hereLabel(here)}><Avatar name={here[0]} size={20} /></span>}
      <span className={c.type === 'quote' ? 'capsule__quote' : 'capsule__title'}>{c.title}</span>
      {c.detail && c.type !== 'quote' && <span className="capsule__detail">{c.detail}</span>}
      {c.chart && <ChartThumb chart={c.chart} sourceId={c.sourceId} />}
      {cite && <span className="capsule__cite"><Cite size={13} aria-hidden="true" /><span>{cite}</span></span>}
      {c.check && <span className="capsule__check"><Flag size={13} aria-hidden="true" /><span>{c.check}</span></span>}
      {(c.date || c.tags?.length || comments > 0) && (
        <span className="capsule__meta">
          {c.date && <span className="date-tag">{capsuleDate(c.date)}</span>}
          {c.tags?.slice(0, 3).map((tag) => <span key={tag} className="tag">#{tag}</span>)}
          {(c.tags?.length ?? 0) > 3 && <span className="tag">+{c.tags!.length - 3}</span>}
          <span className="grow" />
          {comments > 0 && <span className="capsule__comments" title={tn(comments, '{n} open comment', '{n} open comments')}><MessageSquare size={13} /> {comments}</span>}
        </span>
      )}
    </button>
  );
}
