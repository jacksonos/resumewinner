import { describe, it, expect, beforeEach } from 'vitest';
import { openStore } from '@/adapters/sqlite/db';
import { setDepsForTests } from '@/composition';
import { FakeLlm } from '../fakes/fakeLlm';
import { GET } from '@/app/api/offers/route';
import type { Store } from '@/application/ports';

const offer = (id: string, title: string) => ({
  id, title, company: 'Acme', language: 'es', raw: 'x',
  requirements: [{ id: 'r1', text: 'TS', kind: 'must' as const, keywords: ['ts'] }],
});
const fit = { items: [], score: 60, ceiling: 80 };
let store: Store;
beforeEach(() => {
  store = openStore(':memory:');
  setDepsForTests({ store, llm: new FakeLlm({}), exportsDir: '' });
});

describe('GET /api/offers', () => {
  it('empty vault gives []', async () => {
    const r = await GET(new Request('http://t/api/offers'));
    expect(r.status).toBe(200);
    expect(await r.json()).toEqual([]);
  });
  it('lists offers newest first with the summary fields', async () => {
    store.offers.save(offer('a', 'First'), fit);
    store.offers.save(offer('b', 'Second'), fit);
    const j = await (await GET(new Request('http://t/api/offers'))).json();
    expect(j.map((o: { id: string }) => o.id)).toEqual(['b', 'a']);
    expect(j[0]).toEqual({ id: 'b', title: 'Second', company: 'Acme', language: 'es', requirements: 1, score: 60, ceiling: 80 });
  });
});
