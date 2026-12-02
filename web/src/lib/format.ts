import { lang, t } from './i18n.ts';

// Dates and times in the interface's language (lot 6).
const rtf = new Intl.RelativeTimeFormat(lang, { numeric: 'auto' });

export function ago(iso: string | null | undefined): string {
  if (!iso) return '';
  const s = (Date.parse(iso) - Date.now()) / 1000;
  const abs = Math.abs(s);
  if (abs < 45) return t('just now');
  if (abs < 3600) return rtf.format(Math.round(s / 60), 'minute');
  if (abs < 86400) return rtf.format(Math.round(s / 3600), 'hour');
  if (abs < 86400 * 7) return rtf.format(Math.round(s / 86400), 'day');
  // French says « le 28 nov. 2026 », so the date reads like « il y a 5 minutes » after a verb.
  return t('{date}', { date: new Date(iso).toLocaleDateString(lang, { day: 'numeric', month: 'short', year: 'numeric' }) });
}

/** A day and a time: "Nov 28, 03:05 PM", « le 28 nov. à 15:05 ». */
export function when(iso: string | null | undefined): string {
  if (!iso) return '';
  const at = new Date(iso);
  return t('{date}, {time}', {
    date: at.toLocaleDateString(lang, { day: 'numeric', month: 'short' }),
    time: at.toLocaleTimeString(lang, { hour: '2-digit', minute: '2-digit' }),
  });
}

/** A capsule's date (lot 6) as written in the interface's language: 2019, May 2019, 14 May 2019. */
export function capsuleDate(date: string | undefined): string {
  if (!date) return '';
  const [y, m, d] = date.split('-').map(Number);
  if (!m) return String(y);
  const at = new Date(Date.UTC(y, m - 1, d || 1));
  return at.toLocaleDateString(lang, d ? { day: 'numeric', month: 'long', year: 'numeric', timeZone: 'UTC' } : { month: 'long', year: 'numeric', timeZone: 'UTC' });
}

export function initials(name: string, email = ''): string {
  const src = name.trim() || email;
  const parts = src.split(/[\s@._-]+/).filter(Boolean);
  return ((parts[0]?.[0] ?? '?') + (parts[1]?.[0] ?? '')).toUpperCase();
}

/** "840 KB", "2.4 MB" (« 840 Ko », « 2,4 Mo »). */
export function bytes(n: number): string {
  if (n < 1024) return t('{n} B', { n });
  if (n < 1024 * 1024) return t('{n} KB', { n: Math.round(n / 1024) });
  const digits = n < 10 * 1024 * 1024 ? 1 : 0;
  const mb = new Intl.NumberFormat(lang, { minimumFractionDigits: digits, maximumFractionDigits: digits, useGrouping: false });
  if (n < 1024 ** 3) return t('{n} MB', { n: mb.format(n / (1024 * 1024)) });
  // Disks and whole servers (the admin page, lot 7).
  const gb = new Intl.NumberFormat(lang, { maximumFractionDigits: n < 10 * 1024 ** 3 ? 1 : 0, useGrouping: false });
  return t('{n} GB', { n: gb.format(n / 1024 ** 3) });
}
