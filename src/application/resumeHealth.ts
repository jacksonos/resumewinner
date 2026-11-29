import { checkHealth, RULES } from '../domain/health/check';
import type { HealthReport, Rule } from '../domain/health/types';
import type { Store } from './ports';

export interface HealthDeps { store: Pick<Store, 'versions'>; now?: Date }
export type HealthResult = HealthReport & { rules: { id: string; kind: Rule['kind']; source: Rule['source'] }[] };

export function getVersionHealth(deps: HealthDeps, versionId: string): HealthResult {
  const v = deps.store.versions.get(versionId);
  if (!v) throw new Error('VERSION_NOT_FOUND');
  return { ...checkHealth(v.doc, deps.now), rules: RULES.map(({ id, kind, source }) => ({ id, kind, source })) };
}
