import { describe, it, expect } from 'vitest';
import { unionMonths, yearsMonths } from '@/domain/period';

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
  it("Ana's six periods", () => {
    const ps = [p('2021-12', '2022-12'), p('2023-03', '2023-09'), p('2024-12', '2025-01'),
      p('2025-01', '2026-07'), p('2025-06', '2026-05'), p('2026-07', null)];
    const t = unionMonths(ps, '2026-11');
    expect(t).toBe(44);
    expect(yearsMonths(t)).toEqual({ years: 3, months: 8 });
  });
  it('start after end throws', () => {
    expect(() => unionMonths([p('2026-02', '2026-01')], '2026-11')).toThrow('INVALID_PERIOD');
  });
});
