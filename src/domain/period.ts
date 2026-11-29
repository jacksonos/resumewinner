import type { Fact, Period } from './types';

const YM = /^(\d{4})-(0[1-9]|1[0-2])$/;
/** Month index of a strict 'YYYY-MM'. Anything else throws: a NaN here used to turn into a silent 0 months. */
const idx = (ym: string) => {
  const m = typeof ym === 'string' ? YM.exec(ym) : null;
  if (!m) throw new Error('INVALID_PERIOD');
  return +m[1]! * 12 + +m[2]! - 1;
};

/** One side of an extracted period to 'YYYY-MM': 'YYYY' (Jan when starting, Dec when ending), 'YYYY-M' and 'YYYY-MM'; else undefined. */
function normalizePoint(v: unknown, side: 'start' | 'end'): string | undefined {
  const s = typeof v === 'string' ? v.trim() : '';
  const y = /^(\d{4})$/.exec(s);
  if (y) return `${y[1]}-${side === 'start' ? '01' : '12'}`;
  const m = /^(\d{4})-(\d{1,2})$/.exec(s);
  if (m && +m[2]! >= 1 && +m[2]! <= 12) return `${m[1]}-${m[2]!.padStart(2, '0')}`;
  return undefined;
}

/** Cleans a period coming from the model. Uninterpretable (or start after end) gives undefined: no period, nothing invented. null end = present. */
export function normalizePeriod(p: { start?: unknown; end?: unknown } | null | undefined): Period | undefined {
  if (!p) return undefined;
  const start = normalizePoint(p.start, 'start');
  const end = p.end === null ? null : normalizePoint(p.end, 'end');
  if (!start || end === undefined) return undefined;
  return end !== null && start > end ? undefined : { start, end };
}

/** Months of professional experience: roles only (an education line such as "Graduated Aug 2015" never counts). */
export function experienceMonths(facts: Pick<Fact, 'type' | 'period'>[], now: string): number {
  return unionMonths(facts.flatMap((f) => (f.type === 'role' && f.period ? [f.period] : [])), now);
}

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
