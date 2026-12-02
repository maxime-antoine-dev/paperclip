// The interface's language (lot 6): English, the language the code is written in, or
// French. Every sentence on screen goes through `t`, with the English text as its key; a
// language is one dictionary file in `src/i18n/`, and `web/test/i18n.test.ts` fails when a
// sentence has no translation. The choice is kept on the device and applied on reload.

import { fr } from '../i18n/fr.ts';
import { load, save } from './storage.ts';

export type Lang = 'en' | 'fr';
export const LANGS: readonly { id: Lang; label: string }[] = [{ id: 'en', label: 'English' }, { id: 'fr', label: 'Français' }];

/** Outside `paperclip:`, so signing out (which clears that prefix) keeps the choice. */
const KEY = 'paperclip-lang';

function initial(): Lang {
  const chosen = load<string>(KEY);
  if (chosen === 'en' || chosen === 'fr') return chosen;
  const browser = typeof navigator === 'undefined' ? [] : navigator.languages ?? [navigator.language];
  return browser.some((l) => l?.toLowerCase().startsWith('fr')) ? 'fr' : 'en';
}

/** The language of this page load. */
export const lang: Lang = initial();
/** Whether the language was chosen in Settings, rather than taken from the browser. */
export const langChosen = load<string>(KEY) != null;

const dict: Readonly<Record<string, string>> | null = lang === 'fr' ? fr : null;

/**
 * A sentence in the interface's language. `{name}` placeholders are filled from `vars`. A
 * sentence without a translation shows in English.
 */
export function t(text: string, vars?: Readonly<Record<string, string | number>>): string {
  const s = dict?.[text] ?? text;
  return vars ? s.replace(/\{(\w+)\}/g, (m, k: string) => (k in vars ? String(vars[k]) : m)) : s;
}

const plural = new Intl.PluralRules(lang);

/**
 * `t` for a count: the first form for one, the second otherwise, by the language's own rule
 * (French says « 0 capsule »); both take `{n}`.
 */
export const tn = (n: number, one: string, many: string, vars?: Readonly<Record<string, string | number>>) =>
  t(plural.select(n) === 'one' ? one : many, { n, ...vars });

/** Saves the choice (null: follow the browser) and reloads, so every screen takes it. */
export function setLang(l: Lang | null) {
  save(KEY, l ?? undefined);
  location.reload();
}
