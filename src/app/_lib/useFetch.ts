import { useCallback, useEffect, useState } from 'react';

/** GET json on mount; state is set in the promise callback. `reload` refetches, `setData` overrides. */
export function useFetch<T>(url: string) {
  const [data, setData] = useState<T | null>(null);
  const [tick, setTick] = useState(0);
  useEffect(() => {
    let cancelled = false;
    void fetch(url).then((r) => r.json()).then((j: T) => { if (!cancelled) setData(j); });
    return () => { cancelled = true; };
  }, [url, tick]);
  const reload = useCallback(() => setTick((t) => t + 1), []);
  return { data, setData, reload };
}
