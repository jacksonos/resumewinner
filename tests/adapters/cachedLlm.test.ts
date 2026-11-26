import { describe, it, expect } from 'vitest';
import { cachedLlm } from '@/adapters/cachedLlm';
import { FakeLlm } from '../fakes/fakeLlm';
import type { CacheRepo } from '@/application/ports';
import type { Fact, Requirement } from '@/domain/types';

const mem = (): CacheRepo => {
  const m = new Map<string, string>();
  return { get: (k) => m.get(k), set: (k, v) => void m.set(k, v) };
};
const offer = { title: 't', company: 'c', language: 'es', requirements: [] };
const req: Requirement = { id: 'r1', text: 'TS', kind: 'must', keywords: [] };
const fact = (text: string): Fact => ({ id: 'f1', type: 'skill', text, source: 's', status: 'confirmed', tags: [] });
const count = (f: FakeLlm, m: string) => f.calls.filter((c) => c.method === m).length;

describe('cachedLlm', () => {
  it('caches extractOffer on identical input', async () => {
    const inner = new FakeLlm({ offer });
    const llm = cachedLlm(inner, mem());
    expect(await llm.extractOffer('x')).toEqual(offer);
    expect(await llm.extractOffer('x')).toEqual(offer);
    expect(count(inner, 'extractOffer')).toBe(1);
    await llm.extractOffer('y');
    expect(count(inner, 'extractOffer')).toBe(2);
  });

  it('caches mapRequirements; changed fact text misses', async () => {
    const inner = new FakeLlm({ mappings: [{ requirementId: 'r1', coverage: 'covered', factIds: ['f1'] }] });
    const llm = cachedLlm(inner, mem());
    await llm.mapRequirements([req], [fact('a')]);
    await llm.mapRequirements([req], [fact('a')]);
    expect(count(inner, 'mapRequirements')).toBe(1);
    await llm.mapRequirements([req], [fact('b')]);
    expect(count(inner, 'mapRequirements')).toBe(2);
  });

  it('does not cache passthrough methods', async () => {
    const inner = new FakeLlm({ master: { profile: { name: '', headline: '', contactLine: '' }, facts: [] } });
    const llm = cachedLlm(inner, mem());
    await llm.extractMaster('m');
    await llm.extractMaster('m');
    await llm.writeBullets({ requirements: [], facts: [], language: 'es' });
    await llm.writeBullets({ requirements: [], facts: [], language: 'es' });
    const b = { section: 'summary' as const, text: 't', factIds: [] };
    await llm.entails(b, []);
    await llm.entails(b, []);
    expect(count(inner, 'extractMaster')).toBe(2);
    expect(count(inner, 'writeBullets')).toBe(2);
    expect(count(inner, 'entails')).toBe(2);
  });
});

describe('cachedLlm mapRequirements key', () => {
  it('ignores status and other metadata, misses when text changes', async () => {
    const inner = new FakeLlm({ mappings: [] });
    const llm = cachedLlm(inner, mem());
    await llm.mapRequirements([req], [fact('a')]);
    await llm.mapRequirements([req], [{ ...fact('a'), status: 'unverified', source: 'x', tags: ['t'], evidenceNote: 'n' }]);
    expect(count(inner, 'mapRequirements')).toBe(1);
    await llm.mapRequirements([req], [fact('a2')]);
    expect(count(inner, 'mapRequirements')).toBe(2);
  });
});
