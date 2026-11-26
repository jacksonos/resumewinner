import { describe, it, expect } from 'vitest';
import { openStore } from '@/adapters/sqlite/db';
import type { Fact } from '@/domain/types';

const fact: Fact = { id: 'f1', type: 'role', text: 'Dev at X', source: 'cv', status: 'unverified',
  period: { start: '2025-01', end: null }, tags: ['dotnet', 'sql'] };
const doc = { name: 'N', headline: 'H', contactLine: 'C', sections: [] };
const version = { id: 'v1', offerId: 'o1', createdAt: '2026-11-25T00:00:00Z', factIds: ['f1'], dropped: [], doc };

describe('sqlite store', () => {
  it('round-trips facts incl. period and tags', () => {
    const s = openStore(':memory:');
    s.facts.upsertMany([fact, { id: 'f2', type: 'skill', text: 'C#', source: 'cv', status: 'confirmed', tags: [] }]);
    expect(s.facts.get('f1')).toEqual(fact);
    expect(s.facts.all()).toHaveLength(2);
    expect(s.facts.get('nope')).toBeUndefined();
  });
  it('setStatus and update persist', () => {
    const s = openStore(':memory:');
    s.facts.upsertMany([fact]);
    s.facts.setStatus('f1', 'confirmed');
    s.facts.update('f1', { text: 'Dev at Y', evidenceNote: 'repo' });
    expect(s.facts.get('f1')).toMatchObject({ status: 'confirmed', text: 'Dev at Y', evidenceNote: 'repo' });
  });
  it('round-trips profile, offer+fit and cache', () => {
    const s = openStore(':memory:');
    s.profile.set({ name: 'M', headline: 'H', contactLine: 'C' });
    expect(s.profile.get()).toEqual({ name: 'M', headline: 'H', contactLine: 'C' });
    const offer = { id: 'o1', title: 'T', company: 'Co', language: 'es', raw: 'raw',
      requirements: [{ id: 'r1', text: 'x', kind: 'must' as const, keywords: ['k'] }] };
    const fit = { items: [{ requirementId: 'r1', coverage: 'gap' as const, factIds: [], effective: 'gap' as const }], score: 0, ceiling: 0 };
    s.offers.save(offer, fit);
    expect(s.offers.get('o1')).toEqual({ offer, fit });
    expect(s.offers.list()).toEqual([offer]);
    s.cache.set('k', 'v');
    expect(s.cache.get('k')).toBe('v');
    expect(s.cache.get('z')).toBeUndefined();
  });
  it('round-trips versions', () => {
    const s = openStore(':memory:');
    s.versions.save(version);
    expect(s.versions.get('v1')).toEqual(version);
    expect(s.versions.list()).toEqual([version]);
  });
  it('wipe empties every table', () => {
    const s = openStore(':memory:');
    s.facts.upsertMany([fact]);
    s.profile.set({ name: 'M', headline: 'H', contactLine: 'C' });
    s.cache.set('k', 'v');
    s.versions.save(version);
    s.wipe();
    expect(s.facts.all()).toEqual([]);
    expect(s.profile.get()).toBeUndefined();
    expect(s.cache.get('k')).toBeUndefined();
    expect(s.versions.list()).toEqual([]);
    expect(s.offers.list()).toEqual([]);
  });
});
