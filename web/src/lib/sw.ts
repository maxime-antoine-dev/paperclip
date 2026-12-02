// Registers the service worker (offline app shell) and reports when a new version is ready.
import { registerSW } from 'virtual:pwa-register';

type Listener = (reload: () => void) => void;
const listeners = new Set<Listener>();
let waiting: (() => void) | null = null;

export function startServiceWorker() {
  if (!('serviceWorker' in navigator) || import.meta.env.DEV) return;
  const update = registerSW({
    onNeedRefresh() {
      waiting = () => { update(true); };
      listeners.forEach((fn) => fn(waiting!));
    },
  });
}

export function onAppUpdate(fn: Listener) {
  listeners.add(fn);
  if (waiting) fn(waiting);
  return () => { listeners.delete(fn); };
}
