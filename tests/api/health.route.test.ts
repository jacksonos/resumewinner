import { describe, it, expect, beforeEach } from 'vitest';
import { openStore } from '@/adapters/sqlite/db';
import { setDepsForTests } from '@/composition';
import { FakeLlm } from '../fakes/fakeLlm';
import { GET } from '@/app/api/versions/[id]/health/route';

const doc = {
  name: 'Ana Rivera', headline: 'Dev', contactLine: 'ana.rivera@example.com | +34 600 123 456',
  sections: [{ heading: 'Experiencia', entries: [{ title: 'Dev — Acme', dateline: '2025 – 2026', bullets: ['Reduje costes un 20%'] }] }],
};
const call = (id: string) => GET(new Request(`http://x/api/versions/${id}/health`), { params: Promise.resolve({ id }) });

describe('GET /api/versions/[id]/health', () => {
  beforeEach(() => {
    const store = openStore(':memory:');
    store.versions.save({ id: 'v1', offerId: 'o', createdAt: '2026-11-01T00:00:00Z', doc, factIds: [], dropped: [] });
    setDepsForTests({ store, llm: new FakeLlm({}), exportsDir: '' });
  });
  it('200 with report and rules', async () => {
    const r = await call('v1');
    expect(r.status).toBe(200);
    const j = await r.json();
    expect(j.findings).toEqual([]);
    expect(j.rules).toHaveLength(5);
  });
  it('404 for an unknown version', async () => {
    const r = await call('nope');
    expect(r.status).toBe(404);
    expect(await r.json()).toEqual({ error: 'VERSION_NOT_FOUND' });
  });
});
