import { describe, it, expect } from 'vitest';
import { analyzeOffer } from '@/application/analyzeOffer';
import { openStore } from '@/adapters/sqlite/db';
import { FakeLlm } from '../fakes/fakeLlm';
import { cachedLlm } from '@/adapters/cachedLlm';
import type { Fact } from '@/domain/types';

const fact = (id: string, status: Fact['status']): Fact =>
  ({ id, type: 'skill', text: id, source: 's', status, tags: [] });
const offer = { title: 'Dev', company: 'Co', language: 'es', requirements: [
  { text: 'C#', kind: 'must' as const, keywords: ['c#'] },
  { text: 'Next.js', kind: 'must' as const, keywords: ['next'] },
] };

describe('analyzeOffer', () => {
  it('scores with confirmed evidence and persists offer + fit', async () => {
    const store = openStore(':memory:');
    store.facts.upsertMany([fact('csharp', 'confirmed')]);
    const llm = new FakeLlm({ offer, mappings: [
      { requirementId: 'r1', coverage: 'covered', factIds: ['csharp'] },
      { requirementId: 'r2', coverage: 'gap', factIds: [] },
    ] });
    const { offerId, fit } = await analyzeOffer({ llm, store }, 'raw offer');
    expect(fit.score).toBe(50);
    const saved = store.offers.get(offerId)!;
    expect(saved.fit).toEqual(fit);
    expect(saved.offer.requirements.map((r) => r.id)).toEqual(['r1', 'r2']);
    expect(saved.offer.raw).toBe('raw offer');
  });
  it('zero requirements rejects NO_REQUIREMENTS and persists nothing', async () => {
    const store = openStore(':memory:');
    const llm = new FakeLlm({ offer: { ...offer, requirements: [] } });
    await expect(analyzeOffer({ llm, store }, 'raw')).rejects.toThrow('NO_REQUIREMENTS');
    expect(store.offers.list()).toEqual([]);
  });
  it('sends only confirmed and unverified facts to mapRequirements', async () => {
    const store = openStore(':memory:');
    store.facts.upsertMany([fact('a', 'confirmed'), fact('b', 'unverified'), fact('c', 'gap')]);
    const llm = new FakeLlm({ offer });
    await analyzeOffer({ llm, store }, 'raw');
    const call = llm.calls.find((c) => c.method === 'mapRequirements')!;
    expect((call.args[1] as Fact[]).map((f) => f.id).sort()).toEqual(['a', 'b']);
  });
});

describe('analyzeOffer honest ceiling', () => {
  it('confirming all unverified facts then re-analyzing gives score2 === ceiling1', async () => {
    const store = openStore(':memory:');
    store.facts.upsertMany([fact('csharp', 'confirmed'), fact('next', 'unverified')]);
    const inner = new FakeLlm({ offer, mappings: [
      { requirementId: 'r1', coverage: 'covered', factIds: ['csharp'] },
      { requirementId: 'r2', coverage: 'partial', factIds: ['next'] },
    ] });
    const llm = cachedLlm(inner, store.cache);
    const a1 = await analyzeOffer({ llm, store }, 'raw');
    store.facts.setStatus('next', 'confirmed');
    const a2 = await analyzeOffer({ llm, store }, 'raw');
    expect(a1.fit.ceiling).toBe(75);
    expect(a2.fit.score).toBe(a1.fit.ceiling);
    expect(inner.calls.filter((c) => c.method === 'mapRequirements')).toHaveLength(1);
  });
});
