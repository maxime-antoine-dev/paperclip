// A project's activity (lot 5): who changed what on the board, grouped by person and time,
// comments, who joined, publishing. Computed by the server; a capsule in a line opens it.

import { useState } from 'react';
import { Bot, Undo2 } from 'lucide-react';
import { Avatar, Button, Dialog, Spinner, useToast } from '../components/ui.tsx';
import { ago } from '../lib/format.ts';
import { t, tn } from '../lib/i18n.ts';
import { errorText } from '../server/client.ts';
import { undoAppRuns, useActivity, type ActivityItem } from '../server/activity.ts';

type Props = {
  open: boolean; onClose: () => void; projectId: string; share: string | null; onOpenCapsule: (id: string) => void; exists: (id: string) => boolean;
  /** Lot 30: editors undo what an AI app changed. */
  canEdit: boolean;
};

export function ActivityDialog({ open, onClose, projectId, share, onOpenCapsule, exists, canEdit }: Props) {
  const activity = useActivity(projectId, share, open);
  const toast = useToast();
  const [undoing, setUndoing] = useState<string | null>(null);

  async function undo(it: ActivityItem, key: string) {
    setUndoing(key);
    try {
      const r = await undoAppRuns(projectId, it.undo);
      toast(r.kept
        ? tn(r.kept, 'Undone. One change was kept: it was changed again since.', 'Undone. {n} changes were kept: they were changed again since.')
        : t('Undone.'));
    } catch (e) {
      toast(errorText(e));
    } finally {
      setUndoing(null);
    }
  }

  return (
    <Dialog open={open} onClose={onClose} title={t('Activity')}>
      {activity.error ? <p className="form-error">{errorText(activity.error)}</p>
        : !activity.data ? <div className="center"><Spinner label={t('Loading')} /></div>
          : activity.data.length === 0 ? <p className="muted">{t('Nothing yet.')}</p> : (
            <ul className="activity">
              {activity.data.map((it, i) => {
                const key = `${it.kind}-${it.at}-${i}`;
                return (
                <li key={key}>
                  {it.who.ai ? <span className="activity__ai" aria-label={t('AI')}><Bot size={16} /></span> : <Avatar name={it.who.name} size={26} />}
                  <div className="activity__what">
                    <p><strong>{it.who.ai ? t('{name} (AI)', { name: it.who.name }) : it.who.name}</strong> {it.text}</p>
                    {it.capsules.length > 0 && (
                      <p className="activity__capsules">
                        {it.capsules.map((c) => exists(c.id)
                          ? <button key={c.id} type="button" className="link-btn" onClick={() => { onClose(); onOpenCapsule(c.id); }}>{c.title}</button>
                          : <span key={c.id} className="muted">{c.title}</span>)}
                        {it.more > 0 && <span className="muted">{t('and {n} more', { n: it.more })}</span>}
                      </p>
                    )}
                    <time className="muted" dateTime={it.at} title={new Date(it.at).toLocaleString()}>{ago(it.at)}</time>
                    {canEdit && it.undo.length > 0 && (
                      <div>
                        <Button size="sm" variant="ghost" disabled={undoing !== null} onClick={() => void undo(it, key)}
                          title={t('Puts back what {name} changed here, except what was changed again since.', { name: it.who.name })}>
                          {undoing === key ? <Spinner label={t('Undoing')} /> : <Undo2 size={15} />} {t('Undo these changes')}
                        </Button>
                      </div>
                    )}
                  </div>
                </li>
                );
              })}
            </ul>
          )}
    </Dialog>
  );
}
