// A request for an AI on a capsule (lot 31): what the person asks ("find a source for this",
// "write it up"), kept on the capsule with the "waiting for AI" mark until an AI app finishes
// it (`finish_request`), which leaves its answer in the capsule's comments. Shown only when
// some AI can take it (lot 29's `anyAi`).

import { useState, type FormEvent } from 'react';
import { LIMITS, type Capsule } from '@paperclip/core/model';
import type { Op } from '@paperclip/core/ops';
import { Button, Mark } from '../components/ui.tsx';
import { t } from '../lib/i18n.ts';

type Props = { c: Capsule; canEdit: boolean; change: (op: Op) => void };

export function AiRequest({ c, canEdit, change }: Props) {
  const [editing, setEditing] = useState(false);
  const [ask, setAsk] = useState('');
  const open = () => { setAsk(c.ask ?? ''); setEditing(true); };
  const clear = () => change({ op: 'updateCapsule', id: c.id, patch: { aiRequest: null, ask: '' } });

  function send(e: FormEvent) {
    e.preventDefault();
    change({ op: 'updateCapsule', id: c.id, patch: { aiRequest: 'waiting', ask: ask.trim() } });
    setEditing(false);
  }

  if (editing) {
    return (
      <form className="callout callout--ai ai-request" onSubmit={send}>
        <Mark kind="ai" bare />
        <div className="ai-request__body">
          <label htmlFor={`ask-${c.id}`}><strong>{t('What should an AI do with it?')}</strong></label>
          <textarea id={`ask-${c.id}`} rows={3} maxLength={LIMITS.text.ask} value={ask} onChange={(e) => setAsk(e.target.value)} autoFocus
            placeholder={t('Find a source for this, write it up, check the figures…')} />
          <p className="panel__meta">{t('Your AI app finds it when you ask it to do your paperclip requests, and answers in the comments.')}</p>
          <div className="row">
            <Button type="submit" size="sm" variant="primary">{c.aiRequest === 'waiting' ? t('Save the request') : t('Ask')}</Button>
            <Button size="sm" onClick={() => setEditing(false)}>{t('Cancel')}</Button>
          </div>
        </div>
      </form>
    );
  }

  if (c.aiRequest === 'waiting' || c.aiRequest === 'done') {
    const done = c.aiRequest === 'done';
    return (
      <div className="callout callout--ai ai-request">
        <Mark kind="ai" bare />
        <div className="ai-request__body">
          <p><strong>{done ? t('Done by an AI') : t('Waiting for an AI')}</strong>{c.ask ? `: ${c.ask}` : ''}</p>
          <p className="panel__meta">{done ? t('Its answer is in the comments below.') : t('Ask your AI app to do your paperclip requests.')}</p>
          {canEdit && (
            <div className="row">
              <Button size="sm" onClick={open}>{done ? t('Ask again') : t('Change the request')}</Button>
              <Button size="sm" variant="ghost" onClick={clear}>{done ? t('Clear') : t('Withdraw the request')}</Button>
            </div>
          )}
        </div>
      </div>
    );
  }

  return canEdit ? <div><Button size="sm" variant="ghost" onClick={open}><Mark kind="ai" bare /> {t('Ask an AI…')}</Button></div> : null;
}
