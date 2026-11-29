import { describe, it, expect } from 'vitest';
import { getVersionHealth } from '@/application/resumeHealth';
import type { ResumeVersion, VersionRepo } from '@/application/ports';

const doc = {
  name: 'Ana Rivera', headline: 'Dev', contactLine: 'ana.rivera@example.com',
  sections: [{ heading: 'Experiencia', entries: [{ title: 'Dev', org: 'Acme', dateline: '2025 – 2026', bullets: ['Diseñé X'] }] }],
};
const map = new Map<string, ResumeVersion>([['v1', { id: 'v1', offerId: 'o', createdAt: '2026-11-01T00:00:00Z', doc, factIds: [], dropped: [] }]]);
const versions = { get: (id: string) => map.get(id) } as VersionRepo;
const deps = { store: { versions }, now: new Date('2026-11-15T00:00:00Z') };

describe('getVersionHealth', () => {
  it('reports findings and the rule sources', () => {
    const r = getVersionHealth(deps, 'v1');
    expect(r.findings.map((f) => f.ruleId)).toEqual(expect.arrayContaining(['quantified-bullets', 'contact-parseable']));
    expect(r.rules.find((x) => x.id === 'entry-complete')!.source!.url).toMatch(/^https:/);
    expect(r.notChecked[0]!.ruleId).toBe('spelling-grammar');
  });
  it('unknown version', () => expect(() => getVersionHealth(deps, 'nope')).toThrow('VERSION_NOT_FOUND'));
});
