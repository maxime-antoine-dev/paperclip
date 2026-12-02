// Small building blocks. Visual decisions live in styles/tokens.css and styles/ui.css.

import {
  createContext, useCallback, useContext, useEffect, useId, useRef, useState,
  type ButtonHTMLAttributes, type ReactNode,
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
  return (
    <span className={`avatar${me ? ' avatar--me' : ''}`} data-person={me ? undefined : personOf(src.toLowerCase())} aria-hidden="true"
      style={{ width: size, height: size, fontSize: Math.max(10, Math.round(size * 0.42)) }}>{text}</span>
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

/** A modal on desktop (`wide`, or `full` for a work space), a full-screen sheet on phones. Closes on Escape and on the backdrop. */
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
    </dialog>
  );
}

/**
 * A side panel (lot 11): beside the page on a desktop, over it on a tablet, a bottom sheet on
 * a phone (with a scrim). Escape closes it, unless a dialog is open above it.
 */
export function SidePanel({ title, onClose, children, className }: { title: string; onClose: () => void; children: ReactNode; className?: string }) {
  const ref = useRef<HTMLElement>(null);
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
 */
export function Menu({ label, icon, children, align = 'end', text, disabled, button, variant }: {
  label: string; icon?: ReactNode; children: (close: () => void) => ReactNode; align?: 'start' | 'end'; text?: string; disabled?: boolean;
  button?: ReactNode; variant?: Variant;
}) {
  const [open, setOpen] = useState(false);
  const ref = useRef<HTMLDivElement>(null);
  useEffect(() => {
    if (!open) return;
    const onDown = (e: PointerEvent) => { if (!ref.current?.contains(e.target as Node)) setOpen(false); };
    const onKey = (e: KeyboardEvent) => { if (e.key === 'Escape') setOpen(false); };
    document.addEventListener('pointerdown', onDown);
    document.addEventListener('keydown', onKey);
    return () => { document.removeEventListener('pointerdown', onDown); document.removeEventListener('keydown', onKey); };
  }, [open]);
  const toggle = () => setOpen((o) => !o);
  return (
    <div className="menu" ref={ref}>
      {button
        ? <button type="button" className="menu__trigger" title={label} aria-expanded={open} aria-haspopup="menu" disabled={disabled} onClick={toggle}>{button}</button>
        : text
          ? <Button variant={variant} aria-label={label} aria-expanded={open} aria-haspopup="menu" title={label} disabled={disabled} onClick={toggle}>{icon} <span className="hide-sm">{text}</span></Button>
          : <IconButton label={label} aria-expanded={open} aria-haspopup="menu" disabled={disabled} onClick={toggle}>{icon}</IconButton>}
      {open && <div className={`menu__list menu__list--${align}`} role="menu">{children(() => setOpen(false))}</div>}
    </div>
  );
}

export function MenuItem({ onClick, children, danger, disabled }: { onClick: () => void; children: ReactNode; danger?: boolean; disabled?: boolean }) {
  return <button type="button" role="menuitem" className={`menu__item${danger ? ' menu__item--danger' : ''}`} disabled={disabled} onClick={onClick}>{children}</button>;
}

// ---- Toasts --------------------------------------------------------------------------------

type Toast = { id: number; text: string; action?: { label: string; run: () => void } };
const ToastCtx = createContext<(text: string, action?: Toast['action']) => void>(() => {});

export function ToastProvider({ children }: { children: ReactNode }) {
  const [toasts, setToasts] = useState<Toast[]>([]);
  const next = useRef(1);
  const box = useRef<HTMLDivElement>(null);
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
    setTimeout(() => setToasts((t) => t.filter((x) => x.id !== id)), action ? 12000 : 4500);
  }, []);
  return (
    <ToastCtx.Provider value={show}>
      {children}
      <div className="toasts" role="status" aria-live="polite" popover="manual" ref={box}>
        {toasts.map((t) => (
          <div key={t.id} className="toast">
            <span>{t.text}</span>
            {t.action && <Button size="sm" onClick={() => { t.action!.run(); setToasts((x) => x.filter((y) => y.id !== t.id)); }}>{t.action.label}</Button>}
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
