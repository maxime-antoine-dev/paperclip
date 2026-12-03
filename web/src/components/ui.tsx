// Small building blocks. Visual decisions live in styles/tokens.css and styles/ui.css.

import {
  createContext, useCallback, useContext, useEffect, useId, useLayoutEffect, useRef, useState,
  type ButtonHTMLAttributes, type KeyboardEvent as ReactKeyboardEvent, type ReactNode, type RefObject,
} from 'react';
import { CircleHelp, EyeOff, Flag, Sparkles, X } from 'lucide-react';
import { KindIcon, StatusIcon } from './icons.tsx';
import { KINDS, STATUSES, type KindId, type StatusId } from '@paperclip/core/model';
import { t } from '../lib/i18n.ts';

type Variant = 'default' | 'primary' | 'ghost' | 'danger' | 'danger-solid' | 'ai';

export function Button({ variant = 'default', size, className, ...rest }: ButtonHTMLAttributes<HTMLButtonElement> & { variant?: Variant; size?: 'sm' | 'lg' }) {
  const cls = ['btn', variant !== 'default' && `btn--${variant}`, size && `btn--${size}`, className].filter(Boolean).join(' ');
  return <button type="button" {...rest} className={cls} />;
}

export function IconButton({ label, className, ...rest }: ButtonHTMLAttributes<HTMLButtonElement> & { label: string }) {
  return <button type="button" aria-label={label} title={label} {...rest} className={['icon-btn', className].filter(Boolean).join(' ')} />;
}

export function Spinner({ label = t('Loading') }: { label?: string }) {
  return <span className="spinner" role="status" aria-label={label} />;
}

export function Field({ label, hint, children, htmlFor }: { label: string; hint?: ReactNode; children: ReactNode; htmlFor?: string }) {
  return (
    <div className="field">
      <label htmlFor={htmlFor}>{label}</label>
      {children}
      {hint && <span className="field__hint">{hint}</span>}
    </div>
  );
}

/** One of the six person colours, the same for a name everywhere. */
export function personOf(key: string): number {
  let h = 0;
  for (const ch of key) h = (h * 31 + ch.charCodeAt(0)) % 9973;
  return (h % 6) + 1;
}

export function Avatar({ name, email, size = 24, me }: { name: string; email?: string; size?: number; me?: boolean }) {
  const src = (name || email || '?').trim();
  const parts = src.split(/[\s@._-]+/).filter(Boolean);
  const text = ((parts[0]?.[0] ?? '?') + (parts[1]?.[0] ?? '')).toUpperCase();
  // The initials are drawn by the stylesheet (`data-initials`): a picture of the person, never
  // read out nor taken as the words of the button around it (lot 13).
  return (
    <span className={`avatar${me ? ' avatar--me' : ''}`} data-person={me ? undefined : personOf(src.toLowerCase())} data-initials={text} aria-hidden="true"
      style={{ width: size, height: size, fontSize: Math.max(10, Math.round(size * 0.42)) }} />
  );
}

/** Whose work a capsule is, by fill. With `label`, its name beside the symbol (cards, panel). */
export function KindBadge({ kind, label }: { kind: KindId; label?: boolean }) {
  const k = KINDS.find((x) => x.id === kind);
  const group = k?.group ?? 'material';
  if (!label) return <span className={`kind kind--${group}`}><KindIcon kind={kind} /></span>;
  return <span className={`kind kind--label kind--${group}`}><KindIcon kind={kind} />{k ? t(k.label) : ''}</span>;
}

export function StatusSwatch({ status }: { status: StatusId }) {
  return <span className="swatch" data-status={status}><StatusIcon status={status} /></span>;
}

/** A status with its glyph and its word. */
export function StatusChip({ status }: { status: StatusId }) {
  const s = STATUSES.find((x) => x.id === status);
  return <span className="status" data-status={status}><StatusIcon status={status} />{s ? t(s.label) : ''}</span>;
}

const MARK_ICON = { ai: Sparkles, check: Flag, unsure: CircleHelp, hidden: EyeOff } as const;

/**
 * A marker: what an AI made, what is still to check, a guess, what friends cannot see. Its
 * icon always, its word as `children` unless the text beside it says it already (`bare`).
 */
export function Mark({ kind, children, bare, title }: { kind: keyof typeof MARK_ICON; children?: ReactNode; bare?: boolean; title?: string }) {
  const Icon = MARK_ICON[kind];
  return (
    <span className={`mark mark--${kind}${bare ? ' mark--bare' : ''}`} title={title}
      {...(children ? {} : title ? { role: 'img', 'aria-label': title } : { 'aria-hidden': true })}>
      <Icon size={12} />{children}
    </span>
  );
}

/**
 * A modal on desktop (`wide`, or `full` for a work space), a full-screen sheet on phones.
 * Closes on Escape and on the backdrop; the browser puts the focus back on what opened it.
 * It has its own live region, because an open modal hides the rest of the page from screen
 * readers (see `announce`).
 */
export function Dialog({ open, onClose, title, children, wide, full }: { open: boolean; onClose: () => void; title: string; children: ReactNode; wide?: boolean; full?: boolean }) {
  const ref = useRef<HTMLDialogElement>(null);
  const titleId = useId();
  useEffect(() => {
    const d = ref.current;
    if (!d) return;
    if (open && !d.open) d.showModal();
    if (!open && d.open) d.close();
  }, [open]);
  return (
    <dialog ref={ref} className={`dialog${wide ? ' dialog--wide' : ''}${full ? ' dialog--full' : ''}`} aria-labelledby={titleId}
      onCancel={(e) => { e.preventDefault(); onClose(); }}
      onClick={(e) => { if (e.target === ref.current) onClose(); }}>
      {open && (
        <div className="dialog__inner">
          <header className="dialog__head">
            <h2 id={titleId}>{title}</h2>
            <IconButton label={t('Close')} onClick={onClose}><X size={18} /></IconButton>
          </header>
          <div className="dialog__body">{children}</div>
        </div>
      )}
      <div className="visually-hidden" aria-live="polite" data-announcer="dialog" />
    </dialog>
  );
}

/**
 * Puts the focus back where it was when a panel opened, once it closes (lot 13). `open`
 * names what the panel shows (null: closed), and `panel` is the panel. Each time it opens, or
 * shows something else picked from outside it (another card), the element that had the focus
 * is remembered; something else picked without moving the focus forgets it. On closing, the
 * focus goes back there if it was in the panel or lost with it, not if the person has moved
 * on to something else. When there is no such element, or it is gone (the capsule was
 * deleted), the focus goes to the page's main content rather than to nothing.
 */
export function useFocusReturn(open: string | null, panel: RefObject<HTMLElement | null>) {
  const opener = useRef<HTMLElement | null>(null);
  const was = useRef<string | null>(null);
  const restore = useRef(() => {
    const el = opener.current;
    opener.current = null;
    const now = document.activeElement;
    if (now && now !== document.body && !panel.current?.contains(now)) return;
    if (el?.isConnected) { el.focus(); return; }
    const main = document.querySelector<HTMLElement>('main');
    if (!main) return;
    if (!main.hasAttribute('tabindex')) main.tabIndex = -1;
    main.focus({ preventScroll: true });
  });
  // Layout effects run before the panel's own effect moves the focus into it.
  useLayoutEffect(() => {
    const now = document.activeElement;
    const outside = now instanceof HTMLElement && now !== document.body && !panel.current?.contains(now);
    if (open !== null && outside) opener.current = now;
    else if (open !== null && was.current !== null && open !== was.current) opener.current = null;
    if (open === null && was.current !== null) restore.current();
    was.current = open;
  }, [open, panel]);
  useLayoutEffect(() => () => { if (was.current !== null) restore.current(); }, []);
}

/**
 * A side panel (lot 11): beside the page on a desktop, over it on a tablet, a bottom sheet on
 * a phone (with a scrim). Escape closes it, unless a dialog is open above it; the focus then
 * goes back where it was.
 */
export function SidePanel({ title, onClose, children, className }: { title: string; onClose: () => void; children: ReactNode; className?: string }) {
  const ref = useRef<HTMLElement>(null);
  useFocusReturn('open', ref);
  useEffect(() => {
    ref.current?.querySelector<HTMLElement>('[data-autofocus], input, select, textarea, button:not(.panel__close)')?.focus({ preventScroll: true });
    const onKey = (e: KeyboardEvent) => { if (e.key === 'Escape' && !document.querySelector('dialog[open], .menu__list')) onClose(); };
    document.addEventListener('keydown', onKey);
    return () => document.removeEventListener('keydown', onKey);
  }, []); // eslint-disable-line react-hooks/exhaustive-deps
  return (
    <>
      <div className="panel-backdrop" onClick={onClose} aria-hidden="true" />
      <aside className={['panel', className].filter(Boolean).join(' ')} ref={ref} aria-label={title}>
        <div className="panel__head">
          <h2 className="panel__heading">{title}</h2>
          <IconButton className="panel__close" label={t('Close')} onClick={onClose}><X size={18} /></IconButton>
        </div>
        <div className="panel__inner">{children}</div>
      </aside>
    </>
  );
}

/**
 * A menu behind a button: an icon alone, an icon with `text` beside it (hidden on phones), or
 * any `button` content (a breadcrumb's title), which then names the button.
 *
 * The keyboard (lot 13): opening puts the focus on the first item; the arrow keys, Home and
 * End move between items; Escape and Tab close it, back on its button. Choosing an item puts
 * the focus back on the button before the item runs, so a dialog it opens gives the focus
 * back there when it closes.
 */
export function Menu({ label, icon, children, align = 'end', text, disabled, button, variant }: {
  label: string; icon?: ReactNode; children: (close: () => void) => ReactNode; align?: 'start' | 'end'; text?: string; disabled?: boolean;
  button?: ReactNode; variant?: Variant;
}) {
  const [open, setOpen] = useState(false);
  const ref = useRef<HTMLDivElement>(null);
  const trigger = () => ref.current?.querySelector<HTMLButtonElement>(':scope > button');
  const items = () => [...(ref.current?.querySelectorAll<HTMLElement>('[role="menuitem"]:not(:disabled)') ?? [])];
  useEffect(() => {
    if (!open) return;
    items()[0]?.focus();
    const onDown = (e: PointerEvent) => { if (!ref.current?.contains(e.target as Node)) setOpen(false); };
    const onKey = (e: KeyboardEvent) => {
      if (e.key !== 'Escape') return;
      setOpen(false);
      if (ref.current?.contains(document.activeElement)) trigger()?.focus();
    };
    document.addEventListener('pointerdown', onDown);
    document.addEventListener('keydown', onKey);
    return () => { document.removeEventListener('pointerdown', onDown); document.removeEventListener('keydown', onKey); };
  }, [open]);
  const toggle = () => setOpen((o) => !o);
  const close = () => { setOpen(false); trigger()?.focus(); };
  const onTriggerKey = (e: ReactKeyboardEvent) => {
    if ((e.key === 'ArrowDown' || e.key === 'ArrowUp') && !open) { e.preventDefault(); setOpen(true); }
  };
  const onListKey = (e: ReactKeyboardEvent) => {
    const all = items();
    const i = all.indexOf(document.activeElement as HTMLElement);
    const to = e.key === 'ArrowDown' ? (i + 1) % all.length : e.key === 'ArrowUp' ? (i - 1 + all.length) % all.length
      : e.key === 'Home' ? 0 : e.key === 'End' ? all.length - 1 : null;
    if (to !== null) { e.preventDefault(); all[to]?.focus(); }
    // Tab goes on from the menu's button, as if the menu were not there.
    if (e.key === 'Tab') { trigger()?.focus(); setOpen(false); }
  };
  return (
    <div className="menu" ref={ref}>
      {button
        ? <button type="button" className="menu__trigger" title={label} aria-expanded={open} aria-haspopup="menu" disabled={disabled} onClick={toggle} onKeyDown={onTriggerKey}>{button}</button>
        : text
          ? <Button variant={variant} aria-label={label} aria-expanded={open} aria-haspopup="menu" title={label} disabled={disabled} onClick={toggle} onKeyDown={onTriggerKey}>{icon} <span className="visually-hidden-sm">{text}</span></Button>
          : <IconButton label={label} aria-expanded={open} aria-haspopup="menu" disabled={disabled} onClick={toggle} onKeyDown={onTriggerKey}>{icon}</IconButton>}
      {open && <div className={`menu__list menu__list--${align}`} role="menu" aria-label={label} onKeyDown={onListKey}>{children(close)}</div>}
    </div>
  );
}

export function MenuItem({ onClick, children, danger, disabled, checked, pick }: {
  onClick: () => void; children: ReactNode; danger?: boolean; disabled?: boolean;
  /** Lot 34: a choice among others (`pick: 'one'`) or a setting on or off (`'toggle'`), said picked and marked. */
  checked?: boolean; pick?: 'one' | 'toggle';
}) {
  const role = pick === 'one' ? 'menuitemradio' : pick === 'toggle' ? 'menuitemcheckbox' : 'menuitem';
  return (
    <button type="button" role={role} aria-checked={pick ? Boolean(checked) : undefined} tabIndex={-1} className={`menu__item${danger ? ' menu__item--danger' : ''}`} disabled={disabled} onClick={onClick}>
      {pick && <span className="menu__tick" aria-hidden="true">{checked ? '✓' : ''}</span>}
      {children}
    </button>
  );
}

/** A line between groups of items in a menu. */
export function MenuSeparator() {
  return <div className="menu__sep" role="separator" />;
}

/**
 * The arrow keys of a radio group drawn as buttons (`role="radio"`, the segmented controls):
 * they move to the next or previous choice and pick it, as native radios do (lot 13). Give the
 * picked button `tabIndex={0}` and the others `-1`, so Tab enters the group once.
 */
export function onRadioKeys(e: ReactKeyboardEvent<HTMLElement>) {
  const all = [...e.currentTarget.querySelectorAll<HTMLElement>('[role="radio"]:not(:disabled)')];
  const i = all.indexOf(document.activeElement as HTMLElement);
  if (i < 0) return;
  const step = e.key === 'ArrowRight' || e.key === 'ArrowDown' ? 1 : e.key === 'ArrowLeft' || e.key === 'ArrowUp' ? -1 : 0;
  const to = step ? (i + step + all.length) % all.length : e.key === 'Home' ? 0 : e.key === 'End' ? all.length - 1 : -1;
  if (to < 0) return;
  e.preventDefault();
  all[to].focus();
  all[to].click();
}

// ---- Announcements (lot 13) ----------------------------------------------------------------

/**
 * Says something to screen readers without moving the focus: a toast, the save state, where a
 * capsule moved. It goes to the live region of the open dialog on top, if any (an open modal
 * hides the rest of the page from them), else to the page's. Each message is a line of its
 * own, so the same words said twice are heard twice, and goes away after a while.
 */
export function announce(text: string) {
  if (!text || typeof document === 'undefined') return;
  const dialogs = [...document.querySelectorAll<HTMLDialogElement>('dialog[open]')].filter((d) => d.matches(':modal'));
  const region = dialogs.length
    ? dialogs[dialogs.length - 1].querySelector<HTMLElement>('[data-announcer="dialog"]')
    : document.querySelector<HTMLElement>('[data-announcer="page"]');
  if (!region) return;
  const line = document.createElement('p');
  line.textContent = text;
  // A moment after the change that caused it, so it is not lost among the page's own updates.
  setTimeout(() => {
    region.append(line);
    setTimeout(() => line.remove(), 8000);
  }, 60);
}

// ---- Toasts --------------------------------------------------------------------------------

type Toast = { id: number; text: string; action?: { label: string; run: () => void } };
const ToastCtx = createContext<(text: string, action?: Toast['action']) => void>(() => {});

/**
 * Toasts, and the page's live region. A toast is read out through `announce`; it stays while
 * the pointer is on the toasts or the focus is in them (a toast with a button gives time to
 * reach it), and leaves a moment after.
 */
export function ToastProvider({ children }: { children: ReactNode }) {
  const [toasts, setToasts] = useState<Toast[]>([]);
  const next = useRef(1);
  const box = useRef<HTMLDivElement>(null);
  // Held while the pointer is over the toasts or the focus is in them. The focus is read when
  // needed, not kept in a flag: a toast removed with the focus on its button fires no blur in
  // every browser.
  const pointer = useRef(false);
  const held = () => pointer.current || !!box.current?.contains(document.activeElement);
  const expired = useRef(new Set<number>());
  const release = () => {
    if (held()) return;
    const ids = new Set(expired.current);
    expired.current.clear();
    if (ids.size) setTimeout(() => setToasts((ts) => ts.filter((x) => !ids.has(x.id))), 1500);
  };
  // Re-showing the popover puts it above any dialog opened since.
  useEffect(() => {
    const el = box.current;
    if (!el || typeof el.showPopover !== 'function') return;
    try {
      if (el.matches(':popover-open')) el.hidePopover();
      if (toasts.length) el.showPopover();
    } catch { /* popover unsupported: toasts stay under dialogs */ }
  }, [toasts]);
  const show = useCallback((text: string, action?: Toast['action']) => {
    const id = next.current++;
    setToasts((t) => [...t.filter((x) => x.text !== text), { id, text, action }].slice(-3));
    announce(action ? `${text} ${action.label}` : text);
    setTimeout(() => {
      if (held()) expired.current.add(id);
      else setToasts((t) => t.filter((x) => x.id !== id));
    }, action ? 12000 : 4500);
  }, []);
  return (
    <ToastCtx.Provider value={show}>
      {children}
      <div className="visually-hidden" aria-live="polite" data-announcer="page" />
      <div className="toasts" popover="manual" ref={box}
        onPointerEnter={() => { pointer.current = true; }}
        onPointerLeave={() => { pointer.current = false; release(); }}
        onBlur={() => setTimeout(release)}>
        {toasts.map((t) => (
          <div key={t.id} className="toast">
            <span>{t.text}</span>
            {t.action && <Button size="sm" onClick={() => { t.action!.run(); setToasts((x) => x.filter((y) => y.id !== t.id)); setTimeout(release); }}>{t.action.label}</Button>}
          </div>
        ))}
      </div>
    </ToastCtx.Provider>
  );
}

export const useToast = () => useContext(ToastCtx);

export function Logo({ size = 28 }: { size?: number }) {
  return <img src="/logo.svg" width={size} height={size} alt="" className="logo" />;
}
