import type { Period } from './types';

const idx = (ym: string) => { const [y, m] = ym.split('-').map(Number); return y * 12 + m - 1; };

/** Inclusive months covered by the periods; overlaps counted once. */
export function unionMonths(periods: Period[], now: string): number {
  const iv = periods.map((p) => {
    const s = idx(p.start), e = idx(p.end ?? now);
    if (s > e) throw new Error('INVALID_PERIOD');
    return [s, e] as const;
  }).sort((a, b) => a[0] - b[0]);
  let total = 0, curS = 0, curE = -Infinity;
  for (const [s, e] of iv) {
    if (s > curE + 1) { if (curE > -Infinity) total += curE - curS + 1; curS = s; curE = e; }
    else curE = Math.max(curE, e);
  }
  return curE > -Infinity ? total + curE - curS + 1 : 0;
}

export function yearsMonths(total: number): { years: number; months: number } {
  return { years: Math.floor(total / 12), months: total % 12 };
}
