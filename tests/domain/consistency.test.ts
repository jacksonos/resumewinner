import { describe, it, expect } from 'vitest';
import { findOverlaps } from '@/domain/consistency';
import type { Fact } from '@/domain/types';

const role = (id: string, start: string, end: string | null): Fact =>
  ({ id, type: 'role', text: id, source: 's', status: 'confirmed', period: { start, end }, tags: [] });

describe('findOverlaps', () => {
  it('flags overlapping roles', () => {
    const f = findOverlaps([role('andes-bank', '2025-01', '2026-07'), role('nexa-corp', '2025-06', '2026-02')], '2026-11');
    expect(f).toHaveLength(1);
    expect(f[0].kind).toBe('overlap');
    expect(f[0].factIds.sort()).toEqual(['nexa-corp', 'andes-bank']);
  });
  it('returns [] for disjoint roles', () => {
    expect(findOverlaps([role('a', '2021-12', '2022-12'), role('b', '2023-03', '2023-09')], '2026-11')).toEqual([]);
  });
});
