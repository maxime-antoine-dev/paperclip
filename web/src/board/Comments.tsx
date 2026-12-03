// Comments on a capsule (lot 5), in its panel. Editors and the owner write them, everyone
// with access reads them; the author edits or deletes theirs, the owner deletes any, and
// an editor resolves a thread or opens it again. Kept off the board: not an op, not exported.

import { useState, type KeyboardEvent } from 'react';
import { Bot, Check, Pencil, RotateCcw, Trash2 } from 'lucide-react';
import { parseMarkdown } from '@paperclip/core/markdown';
import { Avatar, Button, IconButton, useToast } from '../components/ui.tsx';
import { ago } from '../lib/format.ts';
import { t } from '../lib/i18n.ts';
import { errorText } from '../server/client.ts';
import { addComment, deleteComment, editComment, resolveComment, useComments, type Comment } from '../server/comments.ts';
import { MarkdownBlocks } from '../write/Markdown.tsx';

const MAX = 4000;

type Props = { projectId: string; share: string | null; capsuleId: string; canComment: boolean; meId: string | null; owner: boolean };

export function CapsuleComments({ projectId, share, capsuleId, canComment, meId, owner }: Props) {
  const toast = useToast();
  const all = useComments(projectId, share);
  const list = (all.data ?? []).filter((c) => c.capsuleId === capsuleId);
  const open = list.filter((c) => !c.resolvedAt);
  const resolved = list.filter((c) => c.resolvedAt);
  const [draft, setDraft] = useState('');
  const [editing, setEditing] = useState<{ id: string; text: string } | null>(null);
  const [showResolved, setShowResolved] = useState(false);
  const [busy, setBusy] = useState(false);

  async function run(work: () => Promise<unknown>, after?: () => void) {
    setBusy(true);
    try {
      await work();
      after?.();
    } catch (e) {
      toast(errorText(e));
    } finally {
      setBusy(false);
    }
  }
  const send = () => { const text = draft.trim(); if (text) void run(() => addComment(projectId, capsuleId, text), () => setDraft('')); };
  const save = () => { if (editing?.text.trim()) void run(() => editComment(projectId, editing.id, editing.text.trim()), () => setEditing(null)); };
  const submitOnShortcut = (fn: () => void) => (e: KeyboardEvent) => { if (e.key === 'Enter' && (e.metaKey || e.ctrlKey)) { e.preventDefault(); fn(); } };

  const item = (c: Comment) => (
    <li key={c.id} className={c.resolvedAt ? 'comment is-resolved' : 'comment'}>
      <div className="comment__head">
        <Avatar name={c.author.name} size={22} />
        <strong>{c.author.name}</strong>
        {/* Lot 31: written for its author by an AI app. */}
        {c.via && <span className="comment__via"><Bot size={13} aria-hidden="true" /> {t('via {app}', { app: c.via })}</span>}
        <time className="muted" dateTime={c.createdAt} title={new Date(c.createdAt).toLocaleString()}>{ago(c.createdAt)}{c.editedAt ? ` · ${t('edited')}` : ''}</time>
        <span className="grow" />
        {canComment && (
          c.resolvedAt
            ? <IconButton label={t('Open the comment again')} disabled={busy} onClick={() => void run(() => resolveComment(projectId, c.id, false))}><RotateCcw size={14} /></IconButton>
            : <IconButton label={t('Resolve')} disabled={busy} onClick={() => void run(() => resolveComment(projectId, c.id, true))}><Check size={14} /></IconButton>
        )}
        {canComment && c.author.id === meId && !editing && (
          <IconButton label={t('Edit the comment')} disabled={busy} onClick={() => setEditing({ id: c.id, text: c.body })}><Pencil size={14} /></IconButton>
        )}
        {canComment && (c.author.id === meId || owner) && (
          <IconButton label={t('Delete the comment')} disabled={busy}
            onClick={() => { if (confirm(t('Delete this comment?'))) void run(() => deleteComment(projectId, c.id)); }}><Trash2 size={14} /></IconButton>
        )}
      </div>
      {editing?.id === c.id ? (
        <div className="comment__edit">
          <textarea className="input" rows={3} maxLength={MAX} value={editing.text} autoFocus
            onChange={(e) => setEditing({ id: c.id, text: e.target.value })} onKeyDown={submitOnShortcut(save)} aria-label={t('Edit the comment')} />
          <div className="row row--end">
            <Button size="sm" onClick={() => setEditing(null)}>{t('Cancel')}</Button>
            <Button size="sm" variant="primary" disabled={busy || !editing.text.trim()} onClick={save}>{t('Save')}</Button>
          </div>
        </div>
      ) : (
        <div className="comment__body"><MarkdownBlocks blocks={parseMarkdown(c.body)} /></div>
      )}
      {c.resolvedAt && c.resolvedBy && <p className="comment__resolved muted">{t('Resolved by {name} {when}', { name: c.resolvedBy.name, when: ago(c.resolvedAt) })}</p>}
    </li>
  );

  return (
    <section className="comments">
      <h3>{t('Comments')}{open.length ? <span className="chip__n">{open.length}</span> : null}</h3>
      {list.length === 0 && !canComment && <p className="muted">{t('No comments.')}</p>}
      {open.length > 0 && <ul className="comments__list">{open.map(item)}</ul>}
      {resolved.length > 0 && (
        <>
          <Button size="sm" variant="ghost" onClick={() => setShowResolved((v) => !v)} aria-expanded={showResolved}>
            {showResolved ? t('Hide {n} resolved', { n: resolved.length }) : t('Show {n} resolved', { n: resolved.length })}
          </Button>
          {showResolved && <ul className="comments__list">{resolved.map(item)}</ul>}
        </>
      )}
      {canComment && (
        <div className="comments__new">
          <textarea className="input" rows={2} maxLength={MAX} value={draft} placeholder={t('Comment on this capsule…')} aria-label={t('New comment')}
            onChange={(e) => setDraft(e.target.value)} onKeyDown={submitOnShortcut(send)} />
          <div className="row row--end">
            <span className="muted comments__hint hide-sm">{t('Everyone with access reads it. Ctrl or ⌘ + Enter sends.')}</span>
            <Button size="sm" variant="primary" disabled={busy || !draft.trim()} onClick={send}>{t('Comment')}</Button>
          </div>
        </div>
      )}
    </section>
  );
}
