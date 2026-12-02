// localStorage that never throws: private windows and blocked storage just remember nothing.

export function load<T>(key: string): T | null {
  try {
    const v = localStorage.getItem(key);
    return v == null ? null : (JSON.parse(v) as T);
  } catch {
    return null;
  }
}

export function save(key: string, value: unknown) {
  try {
    if (value === undefined) localStorage.removeItem(key);
    else localStorage.setItem(key, JSON.stringify(value));
  } catch { /* full or blocked: the server still has everything */ }
}

/** Forget everything cached on this device (on sign-out). */
export function clearAll(prefix = 'paperclip:') {
  try {
    for (const k of Object.keys(localStorage)) if (k.startsWith(prefix)) localStorage.removeItem(k);
  } catch { /* blocked */ }
}
