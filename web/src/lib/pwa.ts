// "Install app": Chrome, Edge and Android offer a prompt we can trigger from a button.
// Safari (macOS: File > Add to Dock, iOS: Share > Add to Home Screen) has no prompt.

import { useSyncExternalStore } from 'react';

type InstallEvent = Event & { prompt: () => Promise<void>; userChoice: Promise<{ outcome: string }> };

let deferred: InstallEvent | null = null;
const listeners = new Set<() => void>();
const notify = () => listeners.forEach((f) => f());

window.addEventListener('beforeinstallprompt', (e) => {
  e.preventDefault();
  deferred = e as InstallEvent;
  notify();
});
window.addEventListener('appinstalled', () => { deferred = null; notify(); });

export const isStandalone = () => matchMedia('(display-mode: standalone)').matches
  || (navigator as Navigator & { standalone?: boolean }).standalone === true;

export const isAppleDevice = () => /iPad|iPhone|iPod|Macintosh/.test(navigator.userAgent) && !/Chrome|Edg|Firefox/.test(navigator.userAgent);

export function useCanInstall(): boolean {
  return useSyncExternalStore((f) => { listeners.add(f); return () => listeners.delete(f); }, () => deferred !== null);
}

export async function promptInstall() {
  if (!deferred) return;
  await deferred.prompt();
  await deferred.userChoice.catch(() => null);
  deferred = null;
  notify();
}
