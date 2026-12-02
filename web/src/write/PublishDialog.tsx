// Publishing the piece (lot 9). Its owner publishes a copy at a public address, chooses
// who may find it, and publishes again to update it; members see whether it is published
// and where. Readers get the text, the figures, and each chart with only the columns it
// draws: the board, the notes and the rest of the data stay private. Lot 5 adds the
// friends audience, which works even when the server does not publish to strangers.

import { useEffect, useState } from 'react';
import { Copy, ExternalLink, Globe } from 'lucide-react';
import { AUDIENCES, type Audience } from '@paperclip/core/publishing';
import { Button, Dialog, Spinner, useToast } from '../components/ui.tsx';
import { lang, t, tn } from '../lib/i18n.ts';
import { errorText } from '../server/client.ts';
import { publish, unpublish, type PublicationStatus } from '../server/publishing.ts';
import type { LeftOut, PublishedChart } from './publish.ts';

type Props = {
  open: boolean;
  onClose: () => void;
  projectId: string;
  status: PublicationStatus | undefined;
  /** True while the status is being fetched again: what it says may be out of date. */
  checking: boolean;
  /** The board's version, and how many of your changes it has not saved yet. */
  boardVersion: number;
  pending: number;
  /** Draws the piece's charts for publishing. */
  charts: () => Promise<{ charts: PublishedChart[]; failed: LeftOut[]; withoutStill: number }>;
};

const day = (iso: string) => new Date(iso).toLocaleDateString(lang, { day: 'numeric', month: 'long', year: 'numeric' });

export function PublishDialog({ open, onClose, projectId, status, checking, boardVersion, pending, charts }: Props) {
  const toast = useToast();
  const pub = status?.publication ?? null;
  const live = Boolean(pub?.live);
  // Null until the status has said which audience the piece has: the choice starts from it.
  const [audience, setAudience] = useState<Audience | null>(null);
  const [busy, setBusy] = useState<null | 'drawing' | 'publishing' | 'unpublishing'>(null);
  const [error, setError] = useState('');
  const [failed, setFailed] = useState<LeftOut[]>([]);
  const [withoutStill, setWithoutStill] = useState(0);

  useEffect(() => {
    if (!open) return;
    setAudience(null);
    setError('');
    setFailed([]);
    setWithoutStill(0);
  }, [open]);
  // Without publishing to strangers on this server, only friends can be chosen.
  const offered = (a: Audience) => a === 'friends' || Boolean(status?.enabled);
  useEffect(() => {
    if (!open || audience !== null || !status || checking) return;
    const was = pub?.audience as Audience | undefined;
    setAudience(was && offered(was) ? was : status.enabled ? 'link' : 'friends');
  }, [open, audience, status, checking, pub?.audience]); // eslint-disable-line react-hooks/exhaustive-deps

  async function go() {
    if (!audience) return;
    setError('');
    try {
      setBusy('drawing');
      const drawn = await charts();
      setBusy('publishing');
      await publish(projectId, { audience, charts: drawn.charts, boardVersion });
      setFailed(drawn.failed);
      setWithoutStill(drawn.withoutStill);
      toast(live ? t('Published again: readers see this version now.') : t('Published.'));
    } catch (e) {
      setError(errorText(e));
    } finally {
      setBusy(null);
    }
  }

  async function takeDown() {
    setError('');
    setBusy('unpublishing');
    try {
      await unpublish(projectId);
      toast(t('Unpublished: the address shows nothing until you publish again.'));
    } catch (e) {
      setError(errorText(e));
    } finally {
      setBusy(null);
    }
  }

  // Publishing draws the board as this device has it: wait for its own changes to be saved,
  // and for the status to be fresh (which sources it cites, whether it changed).
  const waiting = checking ? t('Checking…') : pending > 0 ? t('Saving your last changes…') : '';
  const canPublish = Boolean(status?.canPublish);
  const where = pub?.audience === 'public' ? t('Public') : pub?.audience === 'friends' ? t('For your friends') : t('Anyone with the link');

  const copy = async (text: string) => {
    try { await navigator.clipboard.writeText(text); toast(t('Link copied.')); } catch { toast(t('Copy failed: select the link and copy it.')); }
  };

  return (
    <Dialog open={open} onClose={onClose} title={canPublish ? t('Publish the piece') : t('Published piece')} wide>
      {!status ? <div className="center"><Spinner label={t('Loading')} /></div> : (
        <div className="form">
          {pub && live && (
            <section className="publish__where">
              <p><Globe size={15} /> {pub.updatedAt.slice(0, 10) !== pub.publishedAt.slice(0, 10)
                ? t('{audience} since {date}, updated {updated}.', { audience: where, date: day(pub.publishedAt), updated: day(pub.updatedAt) })
                : t('{audience} since {date}.', { audience: where, date: day(pub.publishedAt) })}</p>
              <div className="row">
                <input className="input grow mono" readOnly value={pub.url} aria-label={t('The address')} onFocus={(e) => e.target.select()} />
                <Button onClick={() => void copy(pub.url)}><Copy size={15} /> {t('Copy')}</Button>
                <a className="btn" href={pub.url} target="_blank" rel="noopener"><ExternalLink size={15} /> {t('Open')}</a>
              </div>
              {pub.stale && (
                <p className="callout callout--warning">
                  {canPublish
                    ? t('The board changed since you published. Readers see the published version: publish again to update it.')
                    : t('The board changed since it was published. Readers see the published version.')}
                </p>
              )}
            </section>
          )}
          {pub?.removed && (
            <p className="callout callout--warning">{t('The operator of this server removed this page after a report. It cannot be published again until they restore it.')}</p>
          )}
          {pub && !live && !pub.removed && pub.unpublishedAt && (
            <p className="muted">{t('Unpublished on {date}.', { date: day(pub.unpublishedAt) })} {canPublish ? t('Publishing again brings it back at the same address.') : ''}</p>
          )}
          {!pub && !canPublish && <p className="muted">{t('This piece is not published.')}</p>}

          {canPublish && (
            <>
              <p className="muted">
                {t('Readers get a copy of the piece as it is now: its text, notes and references, its pictures, and each chart with only the columns it draws. The board, your notes and the rest of your data stay private.')}
              </p>
              <fieldset className="choices">
                <legend>{t('Who can find it')}</legend>
                {AUDIENCES.map((a) => (
                  <label key={a.id} className={offered(a.id) ? 'choice' : 'choice is-disabled'}>
                    <input type="radio" name="audience" checked={audience === a.id} disabled={audience === null || !offered(a.id)} onChange={() => setAudience(a.id)} />
                    <span><strong>{t(a.label)}</strong><span className="muted">{offered(a.id) ? t(a.help) : t('Not on this server: it does not publish to strangers.')}</span></span>
                  </label>
                ))}
              </fieldset>
              {status.privateSources.length > 0 && (
                <div className="callout callout--warning">
                  <div>
                    <p>{t('The piece cites sources marked')} <em>{t('Hide from friends')}</em>. {t('Publishing shows their citation, title and link to everyone who reads it:')}</p>
                    <ul className="publish__sources">{status.privateSources.map((s) => <li key={s.id}>{s.title}</li>)}</ul>
                  </div>
                </div>
              )}
              {failed.length > 0 && (
                <div className="callout callout--warning">
                  <div>
                    <p>{tn(failed.length, 'One chart was left out. The page says so where it goes:', '{n} charts were left out. The page says so where they go:')}</p>
                    <ul className="publish__sources">{failed.map((f, i) => <li key={i}><strong>{f.name}</strong>: {f.reason}</li>)}</ul>
                  </div>
                </div>
              )}
              {withoutStill > 0 && (
                <p className="callout">
                  {tn(withoutStill, 'One chart was published without a still picture, to fit in one request: readers without scripts and link previews see its title only.',
                    '{n} charts were published without a still picture, to fit in one request: readers without scripts and link previews see their title only.')}
                </p>
              )}
              {error && <p className="form-error" role="alert">{error}</p>}
              <div className="row row--end">
                {busy ? <span className="sync"><Spinner label={t('Working')} /> {busy === 'drawing' ? t('Drawing the charts…') : busy === 'publishing' ? t('Publishing…') : t('Unpublishing…')}</span>
                  : waiting && <span className="sync"><Spinner label={t('Waiting')} /> {waiting}</span>}
                <div className="grow" />
                {live && <Button variant="danger" disabled={Boolean(busy)} onClick={() => void takeDown()}>{t('Unpublish')}</Button>}
                <Button variant="primary" disabled={Boolean(busy) || Boolean(waiting) || audience === null || Boolean(pub?.removed)} onClick={() => void go()}><Globe size={16} /> {live ? t('Publish again') : t('Publish')}</Button>
              </div>
            </>
          )}
          {!canPublish && <div className="row row--end"><Button onClick={onClose}>{t('Close')}</Button></div>}
        </div>
      )}
    </Dialog>
  );
}
