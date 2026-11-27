'use client';
import { useCallback, useEffect, useSyncExternalStore, type ReactNode } from 'react';
import { errorText, translate, translatePlural, type Key, type PluralBase } from './i18n';
import { getLang, getServerLang, setLang, subscribe } from './langStore';

/**
 * The language is read per component from a module-level store (never from context state):
 * each component hydrates with the server snapshot ('es') whenever it hydrates, then re-renders with the stored value.
 */
export function useLang() {
  return useSyncExternalStore(subscribe, getLang, getServerLang);
}

/** Keeps <html lang> in sync; renders nothing of its own. */
export function LangProvider({ children }: { children: ReactNode }) {
  const lang = useLang();
  useEffect(() => { document.documentElement.lang = lang; }, [lang]);
  return <>{children}</>;
}

export function useT() {
  const lang = useLang();
  const t = useCallback((key: Key, vars?: Record<string, string | number>) => translate(lang, key, vars), [lang]);
  const tp = useCallback((base: PluralBase, n: number) => translatePlural(lang, base, n), [lang]);
  const err = useCallback((code: unknown) => errorText(lang, code), [lang]);
  return { t, tp, err, lang, setLang };
}
