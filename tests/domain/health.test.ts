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
  it('green: organization inside the title', () => {
    for (const title of ['Dev — Acme', 'Dev – Acme', 'Dev - Acme', 'Dev | Acme', 'Dev @ Acme', 'Dev · Acme', 'Dev, Acme'])
      expect(ids(doc([entry({ title, org: undefined })]), 'entry-complete')).toEqual([]);
  });
  it('red: no org and no separator', () => {
    const f = ids(doc([entry({ title: 'Desarrolladora', org: undefined })]), 'entry-complete');
    expect(f.map((x) => x.params.field)).toEqual(['org']);
  });
  it('projects are not checked', () => {
    const d = doc([], { sections: [{ heading: 'Proyectos', entries: [entry({ dateline: undefined, org: undefined })] }] });
    expect(ids(d, 'entry-complete')).toEqual([]);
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

describe('R5 reverse-chronological', () => {
  const dl = (...d: string[]) => doc(d.map((dateline) => entry({ dateline })));
  const probs = (d: ResumeDoc) => ids(d, 'reverse-chronological').map((f) => [f.ref.entry, f.severity, f.params.problem, f.params.months]);
  it('green: es/en formats incl. present/actualidad, no gap', () => {
    expect(probs(dl('jul. 2026 – actualidad', 'feb. 2026 – may. 2026'))).toEqual([]);
    expect(probs(dl('ene 2025 - Present', '2019 – 2024'))).toEqual([]);
  });
  it('green: ISO and bare years', () => expect(probs(dl('2026-07 – Actual', '2024 – 2026-06'))).toEqual([]));
  it('red: out of order', () => expect(probs(dl('2019 – 2024', 'ene 2025 - Present'))).toEqual([[1, 'warn', 'out-of-order', undefined]]));
  it('red: 8-month gap', () => expect(probs(dl('jul. 2026 – actualidad', 'ene 2025 – oct 2025'))).toEqual([[1, 'info', 'gap', 8]]));
  it('red: unparseable dateline', () => expect(probs(dl('mucho tiempo'))).toEqual([[0, 'info', 'unparseable', undefined]]));
  it('present resolves with the injected now', () => {
    const d = dl('2026-12 – Present');
    expect(probs(d)).toEqual([[0, 'info', 'unparseable', undefined]]); // NOW is 2026-11, start is in the future
    expect(checkHealth(d, new Date('2027-01-15T00:00:00Z')).findings.filter((f) => f.ruleId === 'reverse-chronological')).toEqual([]);
  });
});

describe('R6 contact-parseable', () => {
  const missing = (contactLine: string) => ids(doc([entry()], { contactLine }), 'contact-parseable').map((f) => f.params.missing);
  it('green', () => expect(missing('ana.rivera@example.com | +34 600 123 456')).toEqual([]));
  it('red: no phone', () => expect(missing('ana.rivera@example.com | Madrid')).toEqual(['phone']));
  it('red: no email', () => expect(missing('+34 600 123 456')).toEqual(['email']));
  it('red: neither', () => expect(missing('Madrid')).toEqual(['email', 'phone']));
  it('red: an empty or blank line is one finding, not two', () => {
    expect(missing('')).toEqual(['all']);
    expect(missing('   ')).toEqual(['all']);
  });
});

describe('R2 bullet-action-verb', () => {
  it('green', () => expect(ids(doc([entry({ bullets: ['Diseñé una API', 'Led a team of 4'] })]), 'bullet-action-verb')).toEqual([]));
  it('red: weak openings, accents and bullet markers ignored', () => {
    const f = ids(doc([entry({ bullets: ['- Responsable de la API', 'Participé en migraciones', 'In charge of releases', '30 clientes nuevos', 'Built X'] })]), 'bullet-action-verb');
    expect(f.map((x) => [x.ref.bullet, x.params.opening])).toEqual([[0, 'responsable'], [1, 'participe'], [2, 'in charge'], [3, '30']]);
  });
});
