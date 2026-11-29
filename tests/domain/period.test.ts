import { describe, it, expect } from 'vitest';
import { experienceMonths, normalizePeriod, unionMonths, yearsMonths } from '@/domain/period';

const p = (start: string, end: string | null) => ({ start, end });

describe('unionMonths', () => {
  it('counts inclusive months', () => {
    expect(unionMonths([p('2021-12', '2022-12')], '2026-11')).toBe(13);
  });
  it('counts overlaps once', () => {
    expect(unionMonths([p('2024-12', '2025-01'), p('2025-01', '2026-07')], '2026-11')).toBe(20);
  });
  it('open end uses now', () => {
    expect(unionMonths([p('2026-07', null)], '2026-11')).toBe(5);
  });
  it("six periods", () => {
    const ps = [p('2021-12', '2022-12'), p('2023-03', '2023-09'), p('2024-12', '2025-01'),
      p('2025-01', '2026-07'), p('2025-06', '2026-05'), p('2026-07', null)];
    const t = unionMonths(ps, '2026-11');
    expect(t).toBe(44);
    expect(yearsMonths(t)).toEqual({ years: 3, months: 8 });
  });
  it('a malformed period throws instead of returning 0 (year-only was NaN -> 0)', () => {
    expect(() => unionMonths([p('2016', '2020')], '2026-11')).toThrow('INVALID_PERIOD');
    expect(() => unionMonths([p('2016-13', '2020-01')], '2026-11')).toThrow('INVALID_PERIOD');
    expect(() => unionMonths([p('2016-1', '2020-01')], '2026-11')).toThrow('INVALID_PERIOD');
    expect(() => unionMonths([p('2026-07', null)], 'now')).toThrow('INVALID_PERIOD');
  });
  it('start after end throws', () => {
    expect(() => unionMonths([p('2026-02', '2026-01')], '2026-11')).toThrow('INVALID_PERIOD');
  });
});

describe('normalizePeriod', () => {
  it('year-only becomes Jan..Dec, YYYY-M is padded, null end stays present', () => {
    expect(normalizePeriod({ start: '2016', end: '2020' })).toEqual(p('2016-01', '2020-12'));
    expect(normalizePeriod({ start: '2016-3', end: '2020-1' })).toEqual(p('2016-03', '2020-01'));
    expect(normalizePeriod({ start: '2024-12', end: null })).toEqual(p('2024-12', null));
    expect(normalizePeriod({ start: ' 2019 ', end: '2019' })).toEqual(p('2019-01', '2019-12'));
  });
  it('uninterpretable gives undefined, nothing invented', () => {
    for (const x of [undefined, null, { start: 'Aug 2015', end: null }, { start: '2016', end: 'soon' }, { start: '2016', end: undefined },
      { start: '2016-13', end: '2017' }, { start: '2021', end: '2020' }, { start: 2016, end: 2020 }])
      expect(normalizePeriod(x as never), JSON.stringify(x)).toBeUndefined();
  });
  it('normalized year-only periods give real months', () => {
    expect(unionMonths([normalizePeriod({ start: '2016', end: '2020' })!], '2026-11')).toBe(60);
  });
});

describe('experienceMonths', () => {
  it('counts roles only: education "Graduated Aug 2015" is excluded', () => {
    const facts = [
      { type: 'role' as const, period: p('2021-01', '2021-12') },
      { type: 'education' as const, period: p('2015-08', '2015-08') },
      { type: 'project' as const, period: p('2019-01', '2019-12') },
      { type: 'role' as const },
    ];
    expect(experienceMonths(facts, '2026-11')).toBe(12);
  });
});
