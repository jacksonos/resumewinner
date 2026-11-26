import { randomUUID } from 'node:crypto';
import { computeFit } from '../domain/fit';
import type { FitReport, Requirement } from '../domain/types';
import type { LlmPort, Store } from './ports';

export async function analyzeOffer(
  deps: { llm: LlmPort; store: Store }, raw: string,
): Promise<{ offerId: string; fit: FitReport }> {
  const ext = await deps.llm.extractOffer(raw);
  if (ext.requirements.length === 0) throw new Error('NO_REQUIREMENTS');
  const requirements: Requirement[] = ext.requirements.map((r, i) => ({ ...r, id: `r${i + 1}` }));
  const facts = deps.store.facts.all().filter((f) => f.status !== 'gap');
  const mappings = await deps.llm.mapRequirements(requirements, facts);
  const fit = computeFit(requirements, mappings, facts);
  const offerId = randomUUID();
  deps.store.offers.save({ id: offerId, title: ext.title, company: ext.company, language: ext.language, raw, requirements }, fit);
  return { offerId, fit };
}
