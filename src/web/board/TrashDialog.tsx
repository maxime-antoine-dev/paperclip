import type { Board } from '../../shared/model.ts';
import type { Op } from '../../shared/ops.ts';
import { ago } from '../lib/format.ts';
import { Button, Dialog, KindBadge, useToast } from '../components/ui.tsx';

export function TrashDialog({ open, onClose, board, canEdit, dispatch }: {
  open: boolean; onClose: () => void; board: Board; canEdit: boolean; dispatch: (op: Op) => string | null;
}) {
  const toast = useToast();
  const items = [...board.trash].reverse();
  return (
    <Dialog open={open} onClose={onClose} title="Trash">
      {!items.length ? <p className="muted">The trash is empty.</p> : (
        <ul className="trash">
          {items.map((c) => (
            <li key={c.id}>
              <KindBadge kind={c.type} />
              <span className="grow"><strong>{c.title}</strong><br /><span className="muted">Deleted by {c.deletedBy.name} {ago(c.deletedAt)}</span></span>
              {canEdit && (
                <Button size="sm" onClick={() => { const err = dispatch({ op: 'restoreCapsule', id: c.id }); toast(err ?? `“${c.title}” is back.`); }}>Restore</Button>
              )}
            </li>
          ))}
        </ul>
      )}
    </Dialog>
  );
}
