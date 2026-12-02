// Publishing the piece (lot 9). Its owner publishes a copy at a public address, chooses
// who may find it, and publishes again to update it; members see whether it is published
// and where. Readers get the text, the figures, and each chart with only the columns it
// draws: the board, the notes and the rest of the data stay private.

import { useEffect, useState } from 'react';
import { Copy, ExternalLink, Globe } from 'lucide-react';
import { AUDIENCES, type Audience } from '@paperclip/core/publishing';
import { Button, Dialog, Spinner, useToast } from '../components/ui.tsx';
import { errorText } from '../server/client.ts';
import { publish, unpublish, type PublicationStatus } from '../server/publishing.ts';
import type { LeftOut, PublishedChart } from './publish.ts';

type Props = {
  open: boolean;
  onClose: () => void;
  projectId: string;
  /** You own the project: you publish it, or take it down when publishing was turned off. */
  owner: boolean;
  status: PublicationStatus | undefined;
  /** True while the status is being fetched again: what it says may be out of date. */
  checking: boolean;
  /** The board's version, and how many of your changes it has not saved yet. */
  boardVersion: number;
  pending: number;
  /** Draws the piece's charts for publishing. */
  charts: () => Promise<{ charts: PublishedChart[]; failed: LeftOut[]; withoutStill: number }>;
};

const day = (iso: string) => new Date(iso).toLocaleDateString(undefined, { day: 'numeric', month: 'long', year: 'numeric' });

export function PublishDialog({ open, onClose, projectId, owner, status, checking, boardVersion, pending, charts }: Props) {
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
  useEffect(() => {
    if (open && audience === null && status && !checking) setAudience((pub?.audience as Audience | undefined) ?? 'link');
  }, [open, audience, status, checking, pub?.audience]);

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
      toast(live ? 'Published again: readers see this version now.' : 'Published.');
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
      toast('Unpublished: the address shows nothing until you publish again.');
    } catch (e) {
      setError(errorText(e));
    } finally {
      setBusy(null);
    }
  }

  // Publishing draws the board as this device has it: wait for its own changes to be saved,
  // and for the status to be fresh (which sources it cites, whether it changed).
  const waiting = checking ? 'Checking…' : pending > 0 ? 'Saving your last changes…' : '';
  const canPublish = Boolean(status?.canPublish);
  const offButLive = owner && live && status?.enabled === false;

  const copy = async (text: string) => {
    try { await navigator.clipboard.writeText(text); toast('Link copied.'); } catch { toast('Copy failed: select the link and copy it.'); }
  };

  return (
    <Dialog open={open} onClose={onClose} title={canPublish ? 'Publish the piece' : 'Published piece'} wide>
      {!status ? <div className="center"><Spinner label="Loading" /></div> : (
        <div className="form">
          {pub && live && (
            <section className="publish__where">
              <p><Globe size={15} /> {pub.audience === 'public' ? 'Public' : 'Anyone with the link'} since {day(pub.publishedAt)}
                {pub.updatedAt.slice(0, 10) !== pub.publishedAt.slice(0, 10) ? `, updated ${day(pub.updatedAt)}` : ''}.</p>
              <div className="row">
                <input className="input grow mono" readOnly value={pub.url} aria-label="The address" onFocus={(e) => e.target.select()} />
                <Button onClick={() => void copy(pub.url)}><Copy size={15} /> Copy</Button>
                <a className="btn" href={pub.url} target="_blank" rel="noopener"><ExternalLink size={15} /> Open</a>
              </div>
              {pub.stale && (
                <p className="callout callout--warning">
                  The board changed since {canPublish ? 'you' : 'it was'} published. Readers see the published version{canPublish ? ': publish again to update it' : ''}.
                </p>
              )}
            </section>
          )}
          {pub && !live && pub.unpublishedAt && (
            <p className="muted">Unpublished on {day(pub.unpublishedAt)}. {canPublish ? 'Publishing again brings it back at the same address.' : ''}</p>
          )}
          {!pub && !canPublish && <p className="muted">This piece is not published.</p>}
          {offButLive && (
            <>
              <p className="muted">Publishing is turned off on this server: you cannot publish again, but you can take the piece down.</p>
              {error && <p className="form-error" role="alert">{error}</p>}
              <div className="row row--end">
                {busy && <span className="sync"><Spinner label="Working" /> Unpublishing…</span>}
                <div className="grow" />
                <Button onClick={onClose}>Close</Button>
                <Button variant="danger" disabled={Boolean(busy)} onClick={() => void takeDown()}>Unpublish</Button>
              </div>
            </>
          )}

          {canPublish && (
            <>
              <p className="muted">
                Readers get a copy of the piece as it is now: its text, notes and references, its pictures, and each chart with only the
                columns it draws. The board, your notes and the rest of your data stay private.
              </p>
              <fieldset className="choices">
                <legend>Who can find it</legend>
                {AUDIENCES.map((a) => (
                  <label key={a.id} className="choice">
                    <input type="radio" name="audience" checked={audience === a.id} disabled={audience === null} onChange={() => setAudience(a.id)} />
                    <span><strong>{a.label}</strong><span className="muted">{a.help}</span></span>
                  </label>
                ))}
              </fieldset>
              {status.privateSources.length > 0 && (
                <div className="callout callout--warning">
                  <div>
                    <p>The piece cites sources marked <em>Hide from friends</em>. Publishing shows their citation, title and link to everyone who reads it:</p>
                    <ul className="publish__sources">{status.privateSources.map((s) => <li key={s.id}>{s.title}</li>)}</ul>
                  </div>
                </div>
              )}
              {failed.length > 0 && (
                <div className="callout callout--warning">
                  <div>
                    <p>{failed.length === 1 ? 'One chart was' : `${failed.length} charts were`} left out. The page says so where {failed.length === 1 ? 'it goes' : 'they go'}:</p>
                    <ul className="publish__sources">{failed.map((f, i) => <li key={i}><strong>{f.name}</strong>: {f.reason}</li>)}</ul>
                  </div>
                </div>
              )}
              {withoutStill > 0 && (
                <p className="callout">
                  {withoutStill === 1 ? 'One chart was' : `${withoutStill} charts were`} published without a still picture, to fit in one request:
                  readers without scripts and link previews see {withoutStill === 1 ? 'its' : 'their'} title only.
                </p>
              )}
              {error && <p className="form-error" role="alert">{error}</p>}
              <div className="row row--end">
                {busy ? <span className="sync"><Spinner label="Working" /> {busy === 'drawing' ? 'Drawing the charts…' : busy === 'publishing' ? 'Publishing…' : 'Unpublishing…'}</span>
                  : waiting && <span className="sync"><Spinner label="Waiting" /> {waiting}</span>}
                <div className="grow" />
                {live && <Button variant="danger" disabled={Boolean(busy)} onClick={() => void takeDown()}>Unpublish</Button>}
                <Button variant="primary" disabled={Boolean(busy) || Boolean(waiting) || audience === null} onClick={() => void go()}><Globe size={16} /> {live ? 'Publish again' : 'Publish'}</Button>
              </div>
            </>
          )}
          {!canPublish && !offButLive && <div className="row row--end"><Button onClick={onClose}>Close</Button></div>}
        </div>
      )}
    </Dialog>
  );
}
