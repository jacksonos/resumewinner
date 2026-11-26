import type { Fact, FitItem, FitReport, Mapping, Requirement } from './types';

const WEIGHT = { must: 3, nice: 1 } as const;
const COVER = { covered: 1, partial: 0.5, gap: 0 } as const;

export function computeFit(reqs: Requirement[], mappings: Mapping[], facts: Fact[]): FitReport {
  if (reqs.length === 0) throw new Error('NO_REQUIREMENTS');
  const status = new Map(facts.map((f) => [f.id, f.status]));
  const byReq = new Map(mappings.map((m) => [m.requirementId, m]));
  let total = 0, got = 0, max = 0;
  const items: FitItem[] = reqs.map((r) => {
    const m = byReq.get(r.id) ?? { requirementId: r.id, coverage: 'gap' as const, factIds: [] };
    const has = (ok: (s?: string) => boolean) => m.factIds.some((id) => ok(status.get(id)));
    const effective = has((s) => s === 'confirmed') ? m.coverage : 'gap';
    const possible = has((s) => s === 'confirmed' || s === 'unverified') ? m.coverage : 'gap';
    const w = WEIGHT[r.kind];
    total += w; got += w * COVER[effective]; max += w * COVER[possible];
    return { ...m, effective };
  });
  return { items, score: Math.round((100 * got) / total), ceiling: Math.round((100 * max) / total) };
}
