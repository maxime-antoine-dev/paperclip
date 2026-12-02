import type { Board } from '@paperclip/core/model';
import type { Op } from '@paperclip/core/ops';
import { ago } from '../lib/format.ts';
import { t } from '../lib/i18n.ts';
import { Button, Dialog, KindBadge, useToast } from '../components/ui.tsx';

export function TrashDialog({ open, onClose, board, canEdit, dispatch }: {
  open: boolean; onClose: () => void; board: Board; canEdit: boolean; dispatch: (op: Op) => string | null;
}) {
  const toast = useToast();
  const items = [...board.trash].reverse();
  return (
    <Dialog open={open} onClose={onClose} title={t('Trash')}>
      {!items.length ? <p className="muted">{t('The trash is empty.')}</p> : (
        <ul className="trash">
          {items.map((c) => (
            <li key={c.id}>
              <KindBadge kind={c.type} />
              <span className="grow"><strong>{c.title}</strong><br /><span className="muted">{t('Deleted by {name} {when}', { name: c.deletedBy.name, when: ago(c.deletedAt) })}</span></span>
              {canEdit && (
                <Button size="sm" onClick={() => { const err = dispatch({ op: 'restoreCapsule', id: c.id }); toast(err ?? t('“{title}” is back.', { title: c.title })); }}>{t('Restore')}</Button>
              )}
            </li>
          ))}
        </ul>
      )}
    </Dialog>
  );
}
