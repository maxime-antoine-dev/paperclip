// The text of a source's document (lot 33): whether it could be read (the source panel),
// and the passages of your documents that hold the words searched (the library page).

import { useEffect, useState } from 'react';
import { FileSearch } from 'lucide-react';
import type { Source } from '@paperclip/core/sources';
import { Button, Spinner, useToast } from '../components/ui.tsx';
import { t, tn } from '../lib/i18n.ts';
import { errorText } from '../server/client.ts';
import { readSourceText, useSourceText, useTextSearch, type TextHit } from '../server/library.ts';

const UNIT = (unit: string, n: number) => (unit === 'chapter' ? t('chapter {n}', { n }) : unit === 'part' ? t('part {n}', { n }) : t('p. {n}', { n }));

/** Under a source's document: its text read (and how long), being read, or why not. */
export function SourceTextState({ s }: { s: Source }) {
  const toast = useToast();
  const text = useSourceText(s.id, s.file ? `${s.file.name}:${s.file.size}` : '');
  const [busy, setBusy] = useState(false);
  const v = text.data;
  if (!s.file || !v || v.status === 'none') return null;
  if (v.status === 'ok') {
    const n = v.unit === 'chapter' ? tn(v.pages, '{n} chapter', '{n} chapters') : v.unit === 'part' ? tn(v.pages, '{n} part', '{n} parts') : tn(v.pages, '{n} page', '{n} pages');
    return <p className="panel__meta"><FileSearch size={14} aria-hidden="true" /> {t('Its text is read ({n}): the library’s search finds words in it, and AI apps can read it.', { n })}</p>;
  }
  if (v.status === 'reading') {
    async function read() {
      setBusy(true);
      try { await readSourceText(s.id); } catch (e) { toast(errorText(e)); } finally { setBusy(false); }
    }
    return (
      <div className="row">
        <p className="panel__meta">{t('Its text is not read yet.')}</p>
        <Button size="sm" variant="ghost" disabled={busy} onClick={() => void read()}>{busy ? <Spinner label={t('Reading')} /> : <FileSearch size={14} />} {t('Read it now')}</Button>
      </div>
    );
  }
  return <p className="panel__meta">{v.reason}</p>;
}

/** A passage, its found words marked. */
function Passage({ text }: { text: string }) {
  const parts = text.split(/(\u0002[^\u0003]*\u0003)/);
  return <>{parts.map((p, i) => (p.startsWith('\u0002') ? <mark key={i}>{p.slice(1, -1)}</mark> : <span key={i}>{p}</span>))}</>;
}

/** The passages of your documents holding every word searched, below the library's list. */
export function TextHits({ q, titleOf, onOpen }: { q: string; titleOf: (id: string) => string | null; onOpen: (id: string) => void }) {
  // Asked once the typing pauses.
  const [asked, setAsked] = useState(q);
  useEffect(() => {
    const timer = setTimeout(() => setAsked(q), 350);
    return () => clearTimeout(timer);
  }, [q]);
  const hits = useTextSearch(asked);
  const shown = (hits.data ?? []).filter((h: TextHit) => titleOf(h.sourceId) !== null);
  if (asked.trim().length < 3 || !shown.length) return null;
  return (
    <section className="lib__text-hits" aria-label={t('Inside your documents')}>
      <h2>{t('Inside your documents')}</h2>
      <ul>
        {shown.map((h) => (
          <li key={h.sourceId}>
            <button type="button" className="link-btn" onClick={() => onOpen(h.sourceId)}>{titleOf(h.sourceId)}</button>
            <span className="muted"> · {UNIT(h.unit, h.page)}</span>
            <p><Passage text={h.passage} /></p>
          </li>
        ))}
      </ul>
    </section>
  );
}
