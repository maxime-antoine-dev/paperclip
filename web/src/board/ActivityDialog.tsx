// A project's activity (lot 5): who changed what on the board, grouped by person and time,
// comments, who joined, publishing. Computed by the server; a capsule in a line opens it.

import { Bot } from 'lucide-react';
import { Avatar, Dialog, Spinner } from '../components/ui.tsx';
import { ago } from '../lib/format.ts';
import { t } from '../lib/i18n.ts';
import { errorText } from '../server/client.ts';
import { useActivity } from '../server/activity.ts';

type Props = { open: boolean; onClose: () => void; projectId: string; share: string | null; onOpenCapsule: (id: string) => void; exists: (id: string) => boolean };

export function ActivityDialog({ open, onClose, projectId, share, onOpenCapsule, exists }: Props) {
  const activity = useActivity(projectId, share, open);
  return (
    <Dialog open={open} onClose={onClose} title={t('Activity')}>
      {activity.error ? <p className="form-error">{errorText(activity.error)}</p>
        : !activity.data ? <div className="center"><Spinner label={t('Loading')} /></div>
          : activity.data.length === 0 ? <p className="muted">{t('Nothing yet.')}</p> : (
            <ul className="activity">
              {activity.data.map((it, i) => (
                <li key={`${it.kind}-${it.at}-${i}`}>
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
                  </div>
                </li>
              ))}
            </ul>
          )}
    </Dialog>
  );
}
