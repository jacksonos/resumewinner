'use client';
import { createContext, useCallback, useContext, useEffect, useMemo, useSyncExternalStore, type ReactNode } from 'react';
import { errorText, translate, translatePlural, type Key, type Lang, type PluralBase } from './i18n';

const STORAGE_KEY = 'cv.lang';
const listeners = new Set<() => void>();
let memory: Lang = 'es'; // used when localStorage is unavailable

function snapshot(): Lang {
  try {
    const v = localStorage.getItem(STORAGE_KEY);
    if (v === 'es' || v === 'en') return v;
  } catch { /* storage blocked: fall through to memory */ }
  return memory;
}
function subscribe(cb: () => void) {
  listeners.add(cb);
  window.addEventListener('storage', cb);
  return () => { listeners.delete(cb); window.removeEventListener('storage', cb); };
}
function persist(lang: Lang) {
  memory = lang;
  try { localStorage.setItem(STORAGE_KEY, lang); } catch { /* ignore */ }
  listeners.forEach((cb) => cb());
}

interface Ctx { lang: Lang; setLang: (l: Lang) => void }
const LangContext = createContext<Ctx>({ lang: 'es', setLang: () => {} });

const noopSubscribe = () => () => {};

/** Hydration renders with 'es' (the server value) regardless of storage; once mounted the stored language applies. */
export function LangProvider({ children }: { children: ReactNode }) {
  const mounted = useSyncExternalStore(noopSubscribe, () => true, () => false);
  const stored = useSyncExternalStore(subscribe, snapshot, () => 'es' as Lang);
  const lang: Lang = mounted ? stored : 'es';
  useEffect(() => { document.documentElement.lang = lang; }, [lang]);
  const value = useMemo(() => ({ lang, setLang: persist }), [lang]);
  return <LangContext.Provider value={value}>{children}</LangContext.Provider>;
}

export function useT() {
  const { lang, setLang } = useContext(LangContext);
  const t = useCallback((key: Key, vars?: Record<string, string | number>) => translate(lang, key, vars), [lang]);
  const tp = useCallback((base: PluralBase, n: number) => translatePlural(lang, base, n), [lang]);
  const err = useCallback((code: unknown) => errorText(lang, code), [lang]);
  return { t, tp, err, lang, setLang };
}
