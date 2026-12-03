import { useEffect, useRef, useState, type FormEvent } from 'react';
import { Link } from 'react-router';
import { Check, Send, Sparkles, Square, Trash2, X } from 'lucide-react';
import { Button, IconButton, Spinner, useFocusReturn, useToast } from '../components/ui.tsx';
import { errorText } from '../server/client.ts';
import { t, tn } from '../lib/i18n.ts';
import { keys, queryClient } from '../server/query-client.ts';
import { clearChat, decideProposal, sendChat, useAiSettings, useChat, type Chat, type ChatMessage, type Proposal } from '../server/ai.ts';

/** An answer being written: its text so far, and what the AI is looking up. */
type Live = { question: ChatMessage | null; text: string; tool: string | null; proposals: Proposal[] };

const STOPS: Record<string, string> = {
  refused: t('The AI declined to answer this.'),
  limit: t('The answer was cut off: it reached its length limit.'),
  steps: t('The AI stopped after too many lookups. Ask again, more precisely.'),
  stopped: t('You stopped this answer.'),
  running: t('This answer did not finish.'),
};

/** The longest question, as the API takes it. */
const MESSAGE_CHARS = 8000;

/**
 * The chat in a project (lot 3): ask your AI about the board. It reads the board and your
 * library, and proposes changes as cards you accept or reject. Each person has their own
 * chat; what they accept shows in the board's history as made by the AI.
 */
export function ChatPanel({ projectId, canEdit, hidden, onClose, draft }: {
  projectId: string; canEdit: boolean; hidden: boolean; onClose: () => void;
  /** A message put in the box, ready to send or change (a prompt from redact mode); `n` tells two apart. */
  draft?: { text: string; n: number } | null;
}) {
  const toast = useToast();
  const settings = useAiSettings();
  const connected = (settings.data?.connections ?? []).some((c) => c.usable);
  const chat = useChat(projectId, connected);
  const [text, setText] = useState('');
  const [live, setLive] = useState<Live | null>(null);
  const [error, setError] = useState('');
  const [confirmClear, setConfirmClear] = useState(false);
  const abort = useRef<AbortController | null>(null);
  // The answer being written, also kept in a ref: events and decisions read it between renders.
  const liveRef = useRef<Live | null>(null);
  const show = (next: Live | null) => { liveRef.current = next; setLive(next); };
  const end = useRef<HTMLDivElement>(null);
  const box = useRef<HTMLTextAreaElement>(null);

  useEffect(() => {
    if (!draft) return;
    setText(draft.text.slice(0, MESSAGE_CHARS));
    requestAnimationFrame(() => box.current?.focus());
  }, [draft?.n]); // eslint-disable-line react-hooks/exhaustive-deps

  // Opening the chat puts the focus in it, where to type (or on the way to connect an AI),
  // once that has loaded; closing it puts the focus back (lot 13).
  const panel = useRef<HTMLElement>(null);
  useFocusReturn(hidden ? null : 'chat', panel);
  // What had the focus when the chat opened: the focus is taken only while it is still there.
  const wantFocus = useRef<Element | null>(null);
  useEffect(() => { wantFocus.current = hidden ? null : document.activeElement ?? document.body; }, [hidden]);
  useEffect(() => {
    const from = wantFocus.current;
    if (!from) return;
    const now = document.activeElement;
    if (now && now !== from && now !== document.body && !panel.current?.contains(now)) { wantFocus.current = null; return; }
    const el = box.current ?? panel.current?.querySelector<HTMLElement>('.chat__empty a');
    if (el) { wantFocus.current = null; el.focus({ preventScroll: true }); }
  });

  useEffect(() => () => abort.current?.abort(), []);
  useEffect(() => {
    if (!hidden) end.current?.scrollIntoView({ block: 'end' });
  }, [hidden, chat.data?.messages.length, live?.text, live?.proposals.length]);
  useEffect(() => {
    if (hidden) return;
    const onKey = (e: KeyboardEvent) => { if (e.key === 'Escape' && !document.querySelector('dialog[open], .menu__list')) onClose(); };
    document.addEventListener('keydown', onKey);
    return () => document.removeEventListener('keydown', onKey);
  }, [hidden, onClose]);

  const update = (fn: (c: Chat) => Chat) => queryClient.setQueryData<Chat>(keys.chat(projectId), (c) => fn(c ?? { messages: [], proposals: [] }));

  async function ask(e: FormEvent) {
    e.preventDefault();
    const q = text.trim();
    if (!q || live) return;
    setError('');
    // The answer is built in a ref, then shown: the cache is written once, outside a render.
    show({ question: null, text: '', tool: null, proposals: [] });
    const cur = (): Live => liveRef.current ?? { question: null, text: '', tool: null, proposals: [] };
    const ctrl = new AbortController();
    abort.current = ctrl;
    try {
      await sendChat(projectId, q, (ev) => {
        if (ev.type === 'start') {
          setText('');
          show({ ...cur(), question: ev.question });
        } else if (ev.type === 'text') {
          show({ ...cur(), text: cur().text + ev.text, tool: null });
        } else if (ev.type === 'tool') {
          show({ ...cur(), tool: ev.label });
        } else if (ev.type === 'proposal') {
          show({ ...cur(), proposals: [...cur().proposals, ev.proposal] });
        } else if (ev.type === 'done') {
          const { question, proposals: made } = cur();
          update((c) => ({ messages: [...c.messages, ...(question ? [question] : []), ev.answer], proposals: [...c.proposals, ...made] }));
          show(null);
        } else if (ev.type === 'error') {
          setError(ev.message);
        }
      }, ctrl.signal);
    } catch (err) {
      setError(errorText(err));
    } finally {
      abort.current = null;
      // A stream that ended without `done` (stopped, or the connection dropped): what the
      // server saved is the truth.
      show(null);
      void queryClient.invalidateQueries({ queryKey: keys.chat(projectId) });
    }
  }

  async function decide(p: Proposal, accept: boolean) {
    try {
      const next = await decideProposal(projectId, p.id, accept);
      update((c) => ({ ...c, proposals: c.proposals.map((x) => (x.id === next.id ? next : x)) }));
      // A card of the answer still being written lives in `live`, not in the cache yet.
      const l = liveRef.current;
      if (l?.proposals.some((x) => x.id === next.id)) show({ ...l, proposals: l.proposals.map((x) => (x.id === next.id ? next : x)) });
      if (accept) toast(next.problems.length ? tn(next.problems.length, 'Applied, except one change.', 'Applied, except {n} changes.') : t('Applied to the board.'));
    } catch (err) {
      toast(errorText(err));
      void queryClient.invalidateQueries({ queryKey: keys.chat(projectId) });
    }
  }

  async function clear() {
    setConfirmClear(false);
    try { await clearChat(projectId); } catch (err) { toast(errorText(err)); }
  }

  const messages = chat.data?.messages ?? [];
  const proposals = chat.data?.proposals ?? [];
  const byMessage = new Map<string, Proposal[]>();
  for (const p of proposals) if (p.messageId) byMessage.set(p.messageId, [...(byMessage.get(p.messageId) ?? []), p]);

  return (
    <>
    {/* On a phone the chat is a sheet over the board: tapping beside it closes it. */}
    {!hidden && <div className="panel-backdrop" onClick={onClose} aria-hidden="true" />}
    <aside className="panel chat" aria-label={t('Ask your AI')} hidden={hidden} ref={panel}>
      <div className="chat__top">
        <span className="panel__kind"><Sparkles size={16} /> {t('Ask your AI')}</span>
        <div className="row">
          {messages.length > 0 && !live && (
            confirmClear
              ? <><Button size="sm" variant="danger" onClick={clear}>{t('Clear the chat')}</Button><Button size="sm" onClick={() => setConfirmClear(false)}>{t('Keep')}</Button></>
              : <IconButton label={t('Clear the chat')} onClick={() => setConfirmClear(true)}><Trash2 size={16} /></IconButton>
          )}
          <IconButton label={t('Close')} onClick={onClose}><X size={18} /></IconButton>
        </div>
      </div>

      {settings.isPending ? <div className="center"><Spinner /></div> : !connected ? (
        <div className="chat__empty">
          <p>{settings.data?.ollama
            ? t('Connect an AI to ask it about this board: Claude, ChatGPT, OpenRouter, or the Ollama of this server, with your own key.')
            : t('Connect an AI to ask it about this board: Claude, ChatGPT, OpenRouter, with your own key.')}</p>
          <div><Link className="btn btn--primary" to="/settings#ai">{t('Connect an AI')}</Link></div>
        </div>
      ) : (
        <>
          {/* An answer is read once it is written, not word by word as it comes. */}
          <div className="chat__log" aria-live="polite" aria-busy={live ? true : undefined}>
            {chat.isPending && <div className="center"><Spinner /></div>}
            {!chat.isPending && !messages.length && !live && (
              <div className="chat__empty">
                <p>{canEdit
                  ? t('Ask about this board. The AI reads its topics and capsules, and your library, and can propose changes you accept or reject.')
                  : t('Ask about this board. The AI reads its topics and capsules, and your library.')}</p>
                <ul className="chat__ideas">
                  <li>{t('What is missing to make the argument hold?')}</li>
                  <li>{t('Which capsules still need a source?')}</li>
                  {canEdit && <li>{t('Sort the inbox into topics.')}</li>}
                </ul>
              </div>
            )}
            {messages.map((m) => (
              <Message key={m.id} m={m}>
                {(byMessage.get(m.id) ?? []).map((p) => <ProposalCard key={p.id} p={p} canEdit={canEdit} onDecide={decide} />)}
              </Message>
            ))}
            {live && (
              <>
                {live.question && <Message m={live.question} />}
                <div className="chat__msg chat__msg--ai">
                  {live.text ? <p className="chat__text">{live.text}</p> : null}
                  {live.proposals.map((p) => <ProposalCard key={p.id} p={p} canEdit={canEdit} onDecide={decide} />)}
                  <p className="chat__status"><Spinner label={t('Answering')} /> {live.tool ?? (live.text ? t('Writing…') : t('Thinking…'))}</p>
                </div>
              </>
            )}
            {error && <p className="form-error" role="alert">{error}</p>}
            <div ref={end} />
          </div>
          <form className="chat__ask" onSubmit={ask}>
            <textarea ref={box} rows={2} value={text} placeholder={t('Ask about this board')} aria-label={t('Your question')} maxLength={MESSAGE_CHARS}
              onChange={(e) => setText(e.target.value)}
              onKeyDown={(e) => { if (e.key === 'Enter' && !e.shiftKey && !e.nativeEvent.isComposing) { e.preventDefault(); e.currentTarget.form?.requestSubmit(); } }} />
            {live
              ? <IconButton label={t('Stop')} onClick={() => abort.current?.abort()}><Square size={16} /></IconButton>
              : <IconButton label={t('Send')} type="submit" disabled={!text.trim()}><Send size={16} /></IconButton>}
          </form>
        </>
      )}
    </aside>
    </>
  );
}

function Message({ m, children }: { m: ChatMessage; children?: React.ReactNode }) {
  const stop = m.stop ? (m.stop.startsWith('error: ') ? m.stop.slice(7) : STOPS[m.stop] ?? null) : null;
  if (m.role === 'user') return <div className="chat__msg chat__msg--you"><p className="chat__text">{m.text}</p></div>;
  return (
    <div className="chat__msg chat__msg--ai">
      {m.actor && <span className="chat__who">{m.actor.name}</span>}
      {m.text && <p className="chat__text">{m.text}</p>}
      {children}
      {stop && <p className="chat__stop">{stop}</p>}
    </div>
  );
}

function ProposalCard({ p, canEdit, onDecide }: { p: Proposal; canEdit: boolean; onDecide: (p: Proposal, accept: boolean) => Promise<void> }) {
  const [busy, setBusy] = useState(false);
  const act = async (accept: boolean) => { setBusy(true); await onDecide(p, accept); setBusy(false); };
  return (
    <div className={`proposal proposal--${p.status}`}>
      <p className="proposal__summary">{p.summary}</p>
      <ul className="proposal__lines">{p.lines.map((l, i) => <li key={i}>{l}</li>)}</ul>
      {p.problems.length > 0 && (
        <ul className="proposal__problems">{p.problems.map((l, i) => <li key={i}>{l}</li>)}</ul>
      )}
      {p.status === 'pending' ? (
        canEdit ? (
          <div className="row">
            <Button size="sm" variant="primary" disabled={busy} onClick={() => act(true)}><Check size={15} /> {t('Apply')}</Button>
            <Button size="sm" disabled={busy} onClick={() => act(false)}>{t('Reject')}</Button>
          </div>
        ) : <p className="panel__meta">{t('You can view this board, not change it.')}</p>
      ) : (
        <p className="panel__meta">{p.status === 'accepted' ? t('Applied to the board.') : t('Rejected.')}</p>
      )}
    </div>
  );
}
