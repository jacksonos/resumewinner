import { useEffect, useState } from 'react';

/** Whole seconds since `since` (epoch ms), ticking every second; 0 while `since` is null. */
export function useElapsed(since: number | null): number {
  const [now, setNow] = useState(0);
  useEffect(() => {
    if (since === null) return;
    const id = setInterval(() => setNow(Date.now()), 1000);
    return () => clearInterval(id);
  }, [since]);
  return since === null ? 0 : Math.max(0, Math.floor(((now || since) - since) / 1000));
}

/** 75 -> "1:15" */
export const clock = (s: number) => `${Math.floor(s / 60)}:${String(s % 60).padStart(2, '0')}`;
