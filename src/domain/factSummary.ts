import type { Fact, FactType } from './types';

export interface FactSummary {
  total: number;
  byType: Partial<Record<FactType, number>>;
  /** Facts still `unverified`: the ones the interview or the vault asks the user to review. */
  toReview: number;
}

/** Counts of a vault by type and how many still need review. Pure. */
export function summarizeFacts(facts: Pick<Fact, 'type' | 'status'>[]): FactSummary {
  const byType: FactSummary['byType'] = {};
  for (const f of facts) byType[f.type] = (byType[f.type] ?? 0) + 1;
  return { total: facts.length, byType, toReview: facts.filter((f) => f.status === 'unverified').length };
}
