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
  // The browser's bar takes the app's ground, read from the tokens once the theme applies.
  const canvas = getComputedStyle(root).getPropertyValue('--color-canvas').trim();
  if (canvas) document.querySelector('meta[name="theme-color"]')?.setAttribute('content', canvas);
}

export function setTheme(t: ThemeChoice) {
  save(KEY, t === 'system' ? undefined : t);
  applyTheme(t);
}
