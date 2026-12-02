// Small building blocks. Visual decisions live in styles/tokens.css and styles/ui.css.

import {
  createContext, useCallback, useContext, useEffect, useId, useRef, useState,
  type ButtonHTMLAttributes, type ReactNode,
} from 'react';
import { X } from 'lucide-react';
import { KindIcon, StatusIcon } from './icons.tsx';
import { KINDS, type KindId, type StatusId } from '@paperclip/core/model';
import { t } from '../lib/i18n.ts';

type Variant = 'default' | 'primary' | 'ghost' | 'danger' | 'danger-solid';

export function Button({ variant = 'default', size, className, ...rest }: ButtonHTMLAttributes<HTMLButtonElement> & { variant?: Variant; size?: 'sm' }) {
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

export function Avatar({ name, email, size = 28 }: { name: string; email?: string; size?: number }) {
  const src = (name || email || '?').trim();
  const parts = src.split(/[\s@._-]+/).filter(Boolean);
  const text = ((parts[0]?.[0] ?? '?') + (parts[1]?.[0] ?? '')).toUpperCase();
  let h = 0;
  for (const ch of src) h = (h * 31 + ch.charCodeAt(0)) % 360;
  return <span className="avatar" style={{ width: size, height: size, ['--avatar-hue' as string]: h }} aria-hidden="true">{text}</span>;
}

export function KindBadge({ kind }: { kind: KindId }) {
  const group = KINDS.find((k) => k.id === kind)?.group ?? 'material';
  return <span className={`kind kind--${group}`}><KindIcon kind={kind} /></span>;
}

export function StatusSwatch({ status }: { status: StatusId }) {
  return <span className="swatch" data-status={status}><StatusIcon status={status} /></span>;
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

/** A button that opens a small list of actions. */
/** A menu behind a button: an icon alone, or with `text` beside it (hidden on phones). */
export function Menu({ label, icon, children, align = 'end', text, disabled }: {
  label: string; icon: ReactNode; children: (close: () => void) => ReactNode; align?: 'start' | 'end'; text?: string; disabled?: boolean;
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
  return (
    <div className="menu" ref={ref}>
      {text
        ? <Button aria-label={label} aria-expanded={open} aria-haspopup="menu" title={label} disabled={disabled} onClick={() => setOpen((o) => !o)}>{icon} <span className="hide-sm">{text}</span></Button>
        : <IconButton label={label} aria-expanded={open} aria-haspopup="menu" disabled={disabled} onClick={() => setOpen((o) => !o)}>{icon}</IconButton>}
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
