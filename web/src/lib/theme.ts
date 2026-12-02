import { load, save } from './storage.ts';

export type ThemeChoice = 'system' | 'light' | 'dark';
const KEY = 'paperclip:theme';

export function getTheme(): ThemeChoice {
  const t = load<ThemeChoice>(KEY);
  return t === 'light' || t === 'dark' ? t : 'system';
}

export function applyTheme(t: ThemeChoice = getTheme()) {
  const root = document.documentElement;
  if (t === 'system') root.removeAttribute('data-theme');
  else root.setAttribute('data-theme', t);
  const dark = t === 'dark' || (t === 'system' && matchMedia('(prefers-color-scheme: dark)').matches);
  document.querySelector('meta[name="theme-color"]')?.setAttribute('content', dark ? '#141517' : '#f7f7f5');
}

export function setTheme(t: ThemeChoice) {
  save(KEY, t === 'system' ? undefined : t);
  applyTheme(t);
}
