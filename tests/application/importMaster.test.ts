import { describe, it, expect } from 'vitest';
import { importMaster, factId } from '@/application/importMaster';
import { openStore } from '@/adapters/sqlite/db';
import { FakeLlm } from '../fakes/fakeLlm';
import type { ExtractedFact } from '@/application/ports';

const profile = { name: 'Ana', headline: 'Dev', contactLine: 'x@y.z' };
const facts: ExtractedFact[] = [
  { type: 'role', text: 'Dev at Orbit', section: 'Experiencia', period: { start: '2026-07', end: null }, tags: [] },
  { type: 'achievement', text: 'Built API', section: 'Experiencia', parentText: 'Dev at Orbit', tags: ['api'] },
  { type: 'skill', text: 'Next.js [VERIFICAR]', section: 'Skills', tags: [] },
];
const setup = () => ({ store: openStore(':memory:'), llm: new FakeLlm({ master: { profile, facts } }) });

describe('importMaster', () => {
  it('stores facts and profile with status rules and parent link', async () => {
    const d = setup();
    expect(await importMaster(d, '# md')).toEqual({ added: 3, kept: 0 });
    expect(d.store.facts.all()).toHaveLength(3);
    expect(d.store.profile.get()).toEqual(profile);
    const role = d.store.facts.get(factId('role', 'Dev at Orbit'))!;
    expect(d.store.facts.get(factId('achievement', 'Built API'))!.parentId).toBe(role.id);
    expect(d.store.facts.get(factId('skill', 'Next.js [VERIFICAR]'))!.status).toBe('unverified');
  });
  it('is idempotent and keeps user-changed status', async () => {
    const d = setup();
    await importMaster(d, '# md');
    const id = factId('skill', 'Next.js [VERIFICAR]');
    d.store.facts.setStatus(id, 'gap');
    expect(await importMaster(d, '# md')).toEqual({ added: 0, kept: 3 });
    expect(d.store.facts.all()).toHaveLength(3);
    expect(d.store.facts.get(id)!.status).toBe('gap');
  });
  it('factId normalizes text', () => {
    expect(factId('skill', ' C#  ')).toBe(factId('skill', 'c#'));
    expect(factId('skill', 'C#')).toHaveLength(12);
  });
});
