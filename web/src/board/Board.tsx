// The topics and their capsules, with drag and drop: a mouse drags a capsule from anywhere,
// a finger drags it by its symbol (so the page still scrolls under a finger).

import { useEffect, useRef, useState, type FormEvent, type ReactNode } from 'react';
import { ArrowDown, ArrowUp, FilePlus, MessageSquare, MoreHorizontal, Pencil, Plus, Trash2 } from 'lucide-react';
import { byOrder, INBOX, KINDS, STATUSES, type Board, type Capsule, type Topic } from '@paperclip/core/model';
import type { Op } from '@paperclip/core/ops';
import { StatusIcon } from '../components/icons.tsx';
import { ChartThumb } from '../charts/ChartThumb.tsx';
import { Button, IconButton, KindBadge, Menu, MenuItem } from '../components/ui.tsx';
import { hereLabel, initials, useCapsuleMarks } from './marks.ts';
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
};

export function BoardView({ board, canEdit, openId, matches, onOpen, onAdd, dispatch, dropTopic, onAddDocuments }: Props) {
  const rootRef = useRef<HTMLDivElement>(null);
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
      for (const el of topicEl.querySelectorAll<HTMLElement>('.capsule[data-id]')) {
        if (el.dataset.id === drag.id) continue;
        const r = el.getBoundingClientRect();
        if (y < r.top - 3) { before = el.dataset.id!; break; }
        if (y <= r.bottom + 3 && x < r.left + r.width / 2) { before = el.dataset.id!; break; }
      }
      const t = { topic: topicEl.dataset.topic!, before };
      if (drag.target?.topic !== t.topic || drag.target?.before !== t.before) { drag.target = t; setTarget(t); }
    };

    const autoScroll = () => {
      if (!drag?.active) return;
      const top = (document.querySelector('.board-toolbar')?.getBoundingClientRect().bottom ?? 0);
      const edge = 64;
      let dy = 0;
      if (drag.y < top + edge) dy = -Math.ceil((top + edge - drag.y) / 5);
      else if (drag.y > window.innerHeight - edge) dy = Math.ceil((drag.y - (window.innerHeight - edge)) / 5);
      if (dy) { window.scrollBy(0, dy); updateTarget(drag.x, drag.y); }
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
      {board.topics.map((t, i) => (
        <TopicCard key={t.id} topic={t} index={i} count={board.topics.length}
          capsules={board.capsules.filter((c) => c.topic === t.id).sort(byOrder)}
          canEdit={canEdit} openId={openId} dragId={dragId} target={target?.topic === t.id ? target : null}
          dropping={dropTopic === t.id} onAddDocuments={onAddDocuments}
          editing={editing === t.id} setEditing={(v) => setEditing(v ? t.id : null)}
          matches={matches} onOpen={open} onAdd={onAdd} dispatch={dispatch} />
      ))}
    </div>
  );
}

function TopicCard(props: {
  topic: Topic; index: number; count: number; capsules: Capsule[]; canEdit: boolean; openId: string | null;
  dragId: string | null; target: Target | null; editing: boolean; setEditing: (v: boolean) => void;
  matches: (c: Capsule) => boolean; onOpen: (id: string) => void; onAdd: (topicId: string) => void; dispatch: (op: Op) => string | null;
  dropping: boolean; onAddDocuments?: (topicId: string) => void;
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
    <section className={`topic${isInbox ? ' topic--inbox' : ''}${props.dropping ? ' is-over' : ''}`} data-topic={topic.id} aria-label={topic.title}>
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
            <>
              <IconButton label={t('New capsule in {topic}', { topic: topic.title })} onClick={() => props.onAdd(topic.id)}><Plus size={16} /></IconButton>
              <Menu label={t('Options for {topic}', { topic: topic.title })} icon={<MoreHorizontal size={16} />}>
                {(close) => (
                  <>
                    <MenuItem onClick={() => { close(); props.setEditing(true); }}><Pencil size={15} /> {t('Rename')}</MenuItem>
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
            </>
          )}
        </div>
      )}
      {topic.blurb && !editing && <p className="topic__blurb">{topic.blurb}</p>}
      {capsules.length > 0 && (
        <div className="progress progress--thin" aria-hidden="true">
          {STATUSES.map((s) => {
            const n = capsules.filter((c) => c.status === s.id).length;
            return n ? <span key={s.id} data-status={s.id} style={{ width: `${(100 * n) / capsules.length}%` }} /> : null;
          })}
        </div>
      )}
      <div className="capsules">
        {capsules.map((c) => (
          <CapsuleSlot key={c.id} before={target?.before === c.id ? marker : null}>
            <CapsuleChip c={c} dim={!props.matches(c)} open={props.openId === c.id} dragging={props.dragId === c.id} onOpen={props.onOpen} />
          </CapsuleSlot>
        ))}
        {target && target.before === null && marker}
        {!capsules.length && <span className="empty-hint">{isInbox ? (props.onAddDocuments ? t('Nothing to sort. Drop files or links here.') : t('Nothing to sort.')) : canEdit ? t('Drop capsules, files or links here.') : t('Empty.')}</span>}
      </div>
    </section>
  );
}

function CapsuleSlot({ before, children }: { before: ReactNode; children: ReactNode }) {
  return <>{before}{children}</>;
}

const KIND_LABEL = Object.fromEntries(KINDS.map((k) => [k.id, k.label]));
const STATUS_LABEL = Object.fromEntries(STATUSES.map((s) => [s.id, s.label]));

export function CapsuleChip({ c, dim, open, dragging, onOpen }: { c: Capsule; dim?: boolean; open?: boolean; dragging?: boolean; onOpen?: (id: string) => void }) {
  const marks = useCapsuleMarks();
  const comments = marks.comments.get(c.id) ?? 0;
  const here = marks.here.get(c.id) ?? [];
  const flags = [
    c.check && t('to check'), c.aiRequest === 'waiting' && t('waiting for AI'), c.optional && t('optional'),
    comments && tn(comments, '{n} open comment', '{n} open comments'), here.length && hereLabel(here),
  ].filter(Boolean);
  return (
    <button type="button" data-id={c.id} data-status={c.status}
      className={['capsule', c.chart && 'has-chart', c.optional && 'is-optional', dim && 'is-dim', open && 'is-open', dragging && 'is-dragging'].filter(Boolean).join(' ')}
      aria-label={t('{title}. {about}. Open details.', { title: c.title, about: [t(KIND_LABEL[c.type]), t(STATUS_LABEL[c.status]), ...flags].join(', ') })}
      onClick={() => onOpen?.(c.id)}>
      <KindBadge kind={c.type} />
      <span className="capsule__title">{c.title}</span>
      <span className="capsule__status"><StatusIcon status={c.status} /></span>
      {c.chart && <ChartThumb chart={c.chart} sourceId={c.sourceId} />}
      {(c.date || c.tags?.length) && (
        <span className="capsule__tags">
          {c.date && <span className="date-tag">{capsuleDate(c.date)}</span>}
          {c.tags?.slice(0, 2).map((tag) => <span key={tag} className="tag">#{tag}</span>)}
          {(c.tags?.length ?? 0) > 2 && <span className="tag">+{c.tags!.length - 2}</span>}
        </span>
      )}
      {c.check && <span className="mark mark--check capsule__mark" aria-hidden="true">!</span>}
      {c.aiRequest === 'waiting' && <span className="mark mark--ai capsule__mark capsule__mark--ai" aria-hidden="true" />}
      {(comments > 0 || here.length > 0) && (
        <span className="capsule__social" aria-hidden="true">
          {comments > 0 && <span className="capsule__comments" title={tn(comments, '{n} open comment', '{n} open comments')}><MessageSquare size={11} /> {comments}</span>}
          {here.length > 0 && <span className="capsule__here" title={hereLabel(here)}>{here.map(initials).join(' ')}</span>}
        </span>
      )}
    </button>
  );
}
