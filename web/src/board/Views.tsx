// Other views of the same board (lot 6): a list by topic, a table sorted by any column, and a
// timeline of the capsules that have a date. They read the board and open the capsule panel;
// changes are made there, as from the board.

import { useMemo, useState } from 'react';
import { ArrowDown, ArrowUp, CalendarDays, MessageSquare } from 'lucide-react';
import { byOrder, KINDS, STATUSES, type Board, type Capsule } from '@paperclip/core/model';
import { KindBadge, StatusSwatch } from '../components/ui.tsx';
import { capsuleDate, when } from '../lib/format.ts';
import { lang, t, tn } from '../lib/i18n.ts';
import { useCapsuleMarks } from './marks.ts';

type ViewProps = {
  board: Board;
  matches: (c: Capsule) => boolean;
  openId: string | null;
  onOpen: (id: string) => void;
  /** The title of the source a capsule cites, if known. */
  sourceOf: (c: Capsule) => string;
};

const KIND_LABEL: Record<string, string> = Object.fromEntries(KINDS.map((k) => [k.id, k.label]));
const STATUS_LABEL: Record<string, string> = Object.fromEntries(STATUSES.map((s) => [s.id, s.label]));
const STATUS_RANK: Record<string, number> = Object.fromEntries(STATUSES.map((s, i) => [s.id, i]));
const collator = new Intl.Collator(lang, { sensitivity: 'base', numeric: true });

function Tags({ c }: { c: Capsule }) {
  if (!c.tags?.length) return null;
  return <span className="view__tags">{c.tags.map((tag) => <span key={tag} className="tag">#{tag}</span>)}</span>;
}

function Comments({ id }: { id: string }) {
  const n = useCapsuleMarks().comments.get(id) ?? 0;
  return n ? <span className="view__comments" title={tn(n, '{n} open comment', '{n} open comments')}><MessageSquare size={12} aria-hidden="true" /> {n}</span> : null;
}

function Empty({ any }: { any: boolean }) {
  return <p className="muted view__empty">{any ? t('No capsule matches the search and filters.') : t('No capsules yet.')}</p>;
}

/** Capsules by topic, one line each. */
export function ListView({ board, matches, openId, onOpen }: ViewProps) {
  const topics = board.topics
    .map((topic) => ({ topic, items: board.capsules.filter((c) => c.topic === topic.id && matches(c)).sort(byOrder) }))
    .filter((g) => g.items.length);
  if (!topics.length) return <Empty any={board.capsules.length > 0} />;
  return (
    <div className="view view--list">
      {topics.map(({ topic, items }) => (
        <section key={topic.id} className="view__group" aria-label={topic.title}>
          <h2 className="section-title">{topic.title} <span className="chip__n">{items.length}</span></h2>
          <ul className="view__rows">
            {items.map((c) => (
              <li key={c.id}>
                <button type="button" className={c.id === openId ? 'view__row is-open' : 'view__row'} onClick={() => onOpen(c.id)}>
                  <KindBadge kind={c.type} />
                  <span className="view__title">{c.title}</span>
                  <Tags c={c} />
                  {c.date && <span className="date-tag">{capsuleDate(c.date)}</span>}
                  <Comments id={c.id} />
                  <span className="view__status"><StatusSwatch status={c.status} /> <span className="visually-hidden-sm">{t(STATUS_LABEL[c.status])}</span></span>
                </button>
              </li>
            ))}
          </ul>
        </section>
      ))}
    </div>
  );
}

type Column = 'title' | 'topic' | 'kind' | 'status' | 'tags' | 'date' | 'source' | 'updated';
const COLUMNS: { id: Column; label: string }[] = [
  { id: 'title', label: t('Title') }, { id: 'topic', label: t('Topic') }, { id: 'kind', label: t('Kind') }, { id: 'status', label: t('Status') },
  { id: 'tags', label: t('Tags') }, { id: 'date', label: t('Date') }, { id: 'source', label: t('Source') }, { id: 'updated', label: t('Changed') },
];

/** One row per capsule, sorted by the column clicked (again: the other way). */
export function TableView({ board, matches, openId, onOpen, sourceOf }: ViewProps) {
  const [sort, setSort] = useState<{ by: Column; dir: 1 | -1 }>({ by: 'topic', dir: 1 });
  const topicAt = useMemo(() => new Map(board.topics.map((x, i) => [x.id, i])), [board.topics]);
  const topicTitle = useMemo(() => new Map(board.topics.map((x) => [x.id, x.title])), [board.topics]);
  const rows = useMemo(() => {
    const list = board.capsules.filter(matches);
    const text = (a: string, b: string) => collator.compare(a, b);
    const cmp = (a: Capsule, b: Capsule): number => {
      switch (sort.by) {
        case 'title': return text(a.title, b.title);
        case 'topic': return (topicAt.get(a.topic) ?? 0) - (topicAt.get(b.topic) ?? 0) || a.order - b.order;
        case 'kind': return text(t(KIND_LABEL[a.type]), t(KIND_LABEL[b.type]));
        case 'status': return STATUS_RANK[a.status] - STATUS_RANK[b.status];
        case 'tags': return text((a.tags ?? []).join(' ') || '￿', (b.tags ?? []).join(' ') || '￿');
        // Undated last, whichever way.
        case 'date': return a.date && b.date ? (a.date < b.date ? -1 : a.date > b.date ? 1 : 0) : a.date ? -sort.dir : b.date ? sort.dir : 0;
        case 'source': return text(sourceOf(a) || '￿', sourceOf(b) || '￿');
        case 'updated': return a.updatedAt < b.updatedAt ? -1 : a.updatedAt > b.updatedAt ? 1 : 0;
      }
    };
    return list.sort((a, b) => cmp(a, b) * sort.dir || text(a.title, b.title));
  }, [board.capsules, matches, sort, topicAt, sourceOf]);

  if (!rows.length) return <Empty any={board.capsules.length > 0} />;
  return (
    <div className="view view--table">
      <table className="data-table">
        <thead>
          <tr>
            {COLUMNS.map((col) => (
              <th key={col.id} scope="col" aria-sort={sort.by === col.id ? (sort.dir === 1 ? 'ascending' : 'descending') : undefined}
                className={col.id === 'source' || col.id === 'updated' || col.id === 'tags' ? 'hide-sm' : undefined}>
                <button type="button" onClick={() => setSort((s) => ({ by: col.id, dir: s.by === col.id ? (s.dir === 1 ? -1 : 1) : 1 }))}>
                  {col.label} {sort.by === col.id && (sort.dir === 1 ? <ArrowUp size={12} aria-hidden="true" /> : <ArrowDown size={12} aria-hidden="true" />)}
                </button>
              </th>
            ))}
          </tr>
        </thead>
        <tbody>
          {rows.map((c) => (
            <tr key={c.id} className={c.id === openId ? 'is-open' : undefined}>
              <th scope="row">
                <button type="button" className="link-btn" onClick={() => onOpen(c.id)}>{c.title}</button> <Comments id={c.id} />
              </th>
              <td>{topicTitle.get(c.topic) ?? ''}</td>
              <td><span className="nowrap"><KindBadge kind={c.type} /> {t(KIND_LABEL[c.type])}</span></td>
              <td><span className="nowrap"><StatusSwatch status={c.status} /> {t(STATUS_LABEL[c.status])}</span></td>
              <td className="hide-sm"><Tags c={c} /></td>
              <td className="nowrap">{capsuleDate(c.date)}</td>
              <td className="hide-sm">{sourceOf(c)}</td>
              <td className="hide-sm nowrap muted">{when(c.updatedAt)}</td>
            </tr>
          ))}
        </tbody>
      </table>
    </div>
  );
}

/** The capsules that have a date, oldest first, by year. */
export function TimelineView({ board, matches, openId, onOpen }: ViewProps) {
  const shown = board.capsules.filter(matches);
  const dated = shown.filter((c) => c.date).sort((a, b) => (a.date! < b.date! ? -1 : a.date! > b.date! ? 1 : a.order - b.order));
  const undated = shown.length - dated.length;
  const topicTitle = new Map(board.topics.map((x) => [x.id, x.title]));
  const years: { year: string; items: Capsule[] }[] = [];
  for (const c of dated) {
    const year = c.date!.slice(0, 4);
    if (years.at(-1)?.year !== year) years.push({ year, items: [] });
    years.at(-1)!.items.push(c);
  }
  if (!shown.length) return <Empty any={board.capsules.length > 0} />;
  if (!dated.length) {
    return (
      <p className="muted view__empty">
        <CalendarDays size={16} aria-hidden="true" /> {t('No capsule here has a date. Give one a date in its form to place it on the timeline.')}
      </p>
    );
  }
  return (
    <div className="view view--timeline">
      <ol className="timeline">
        {years.map(({ year, items }) => (
          <li key={year} className="timeline__year">
            <h2 className="timeline__label">{year}</h2>
            <ol className="timeline__items">
              {items.map((c) => (
                <li key={c.id}>
                  <button type="button" className={c.id === openId ? 'timeline__item is-open' : 'timeline__item'} onClick={() => onOpen(c.id)}>
                    <time className="timeline__date" dateTime={c.date}>{capsuleDate(c.date)}</time>
                    <span className="timeline__what">
                      <span className="view__title"><KindBadge kind={c.type} /> {c.title}</span>
                      <span className="muted">{topicTitle.get(c.topic) ?? ''}</span>
                      <Tags c={c} />
                    </span>
                  </button>
                </li>
              ))}
            </ol>
          </li>
        ))}
      </ol>
      {undated > 0 && <p className="muted view__empty">{tn(undated, '{n} capsule without a date is not shown.', '{n} capsules without a date are not shown.')}</p>}
    </div>
  );
}
