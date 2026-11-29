import { describe, it, expect } from 'vitest';
import { checkHealth, RULES } from '@/domain/health/check';
import type { Entry, ResumeDoc } from '@/domain/resumeDoc';

const NOW = new Date('2026-11-15T00:00:00Z');
const entry = (over: Partial<Entry> = {}): Entry => ({
  title: 'Desarrolladora', org: 'Acme', dateline: 'jul. 2025 – actualidad', bullets: ['Reduje el tiempo de carga un 30%'], ...over,
});
const doc = (entries: Entry[], over: Partial<ResumeDoc> = {}): ResumeDoc => ({
  name: 'Ana Rivera', headline: 'Dev', contactLine: 'ana.rivera@example.com | +34 600 123 456',
  sections: [{ heading: 'Experiencia', entries }], ...over,
});
const ids = (d: ResumeDoc, ruleId: string) => checkHealth(d, NOW).findings.filter((f) => f.ruleId === ruleId);

describe('report shape', () => {
  it('is deterministic', () => {
    const d = doc([entry({ org: '' })]);
    expect(checkHealth(d, NOW)).toEqual(checkHealth(d, NOW));
  });
  it('declares spelling as not checked', () => {
    expect(checkHealth(doc([entry()]), NOW).notChecked).toContainEqual({ ruleId: 'spelling-grammar', reason: 'needs-dictionary-or-llm' });
  });
  it('lists every rule with its source kind', () => {
    expect(checkHealth(doc([entry()]), NOW).rulesChecked).toEqual(RULES.map((r) => r.id));
    for (const r of RULES) expect(r.kind === 'convention' ? r.source === null : !!r.source).toBe(true);
  });
  it('sections without entries produce nothing', () => {
    const d = doc([], { sections: [{ heading: 'Experiencia', entries: [] }, { heading: 'Habilidades', list: ['TS'] }] });
    expect(ids(d, 'entry-complete')).toEqual([]);
  });
});

describe('R1 entry-complete', () => {
  it('green', () => expect(ids(doc([entry()]), 'entry-complete')).toEqual([]));
  it('red: one finding per missing field', () => {
    const f = ids(doc([entry(), entry({ org: ' ', dateline: undefined })]), 'entry-complete');
    expect(f.map((x) => [x.ref.entry, x.params.field])).toEqual([[1, 'org'], [1, 'dateline']]);
  });
});

describe('R4 quantified-bullets', () => {
  it('green: 1 of 3 has a digit (0.33)', () =>
    expect(ids(doc([entry({ bullets: ['Reduje costes 20%', 'Diseñé X', 'Mejoré Y'] })]), 'quantified-bullets')).toEqual([]));
  it('red: ratio below threshold, one info finding', () => {
    const f = ids(doc([entry({ bullets: ['Diseñé X', 'Mejoré Y', 'Lideré Z', 'Reduje costes 20%'] }), entry({ bullets: ['Escribí docs', 'Armé CI', 'Migré BD'] })]), 'quantified-bullets');
    expect(f).toEqual([{ ruleId: 'quantified-bullets', severity: 'info', ref: { section: '*' }, params: { ratio: 0.14, total: 7, withNumbers: 1 } }]);
  });
  it('no bullets, no finding', () => expect(ids(doc([entry({ bullets: [] })]), 'quantified-bullets')).toEqual([]));
});

describe('R2 bullet-action-verb', () => {
  it('green', () => expect(ids(doc([entry({ bullets: ['Diseñé una API', 'Led a team of 4'] })]), 'bullet-action-verb')).toEqual([]));
  it('red: weak openings, accents and bullet markers ignored', () => {
    const f = ids(doc([entry({ bullets: ['- Responsable de la API', 'Participé en migraciones', 'In charge of releases', '30 clientes nuevos', 'Built X'] })]), 'bullet-action-verb');
    expect(f.map((x) => [x.ref.bullet, x.params.opening])).toEqual([[0, 'responsable'], [1, 'participe'], [2, 'in charge'], [3, '30']]);
  });
});
