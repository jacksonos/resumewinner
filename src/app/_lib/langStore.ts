import type { Lang } from './i18n';

const STORAGE_KEY = 'cv.lang';
const listeners = new Set<() => void>();
let memory: Lang = 'es'; // used when localStorage is unavailable

/** Current language on the client: stored value, else the in-memory one. */
export function getLang(): Lang {
  try {
    const v = localStorage.getItem(STORAGE_KEY);
    if (v === 'es' || v === 'en') return v;
  } catch { /* storage blocked: fall through to memory */ }
  return memory;
}

/** What the server renders; every component must use it for its own hydration pass. */
export const getServerLang = (): Lang => 'es';

export function setLang(lang: Lang): void {
  memory = lang;
  try { localStorage.setItem(STORAGE_KEY, lang); } catch { /* ignore */ }
  listeners.forEach((cb) => cb());
}

export function subscribe(cb: () => void): () => void {
  listeners.add(cb);
  if (typeof window !== 'undefined') window.addEventListener('storage', cb);
  return () => { listeners.delete(cb); if (typeof window !== 'undefined') window.removeEventListener('storage', cb); };
}
