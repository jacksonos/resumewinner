import { describe, it, expect } from 'vitest';
import { en, es } from '@/app/_lib/i18n';
import { findingText, findingWhere, ruleNameKey } from '@/app/_lib/health';
import { checkHealth, RULES } from '@/domain/health/check';
import type { ResumeDoc } from '@/domain/resumeDoc';

// Ana Rivera: a CV that trips every rule at least once.
const bad: ResumeDoc = {
  name: 'Ana Rivera', headline: 'Dev', contactLine: 'Madrid',
  sections: [{ heading: 'Experiencia', entries: [
    { title: '', dateline: '2019 – 2020', bullets: ['Responsable de X', 'Hice Y', 'Hice Z'] },
    { title: 'Dev', dateline: '2026-01 – Present', bullets: ['Diseñé W'] },
    { title: 'Dev — Acme', dateline: 'algún día', bullets: [] },
    { title: 'Dev — Acme', dateline: '2010 – 2011', bullets: [] },
  ] }],
};
const NOW = new Date('2026-11-15T00:00:00Z');

describe('health dictionary', () => {
  it('es and en have the same health keys', () => {
    const k = (d: object) => Object.keys(d).filter((x) => x.startsWith('health.')).sort();
    expect(k(es)).toEqual(k(en));
    expect(k(es).length).toBeGreaterThan(20);
  });
  it('every rule has a name and every plural has both forms', () => {
    for (const r of RULES) expect(es[ruleNameKey(r.id)]).toBeTruthy();
    for (const d of [es, en]) for (const key of Object.keys(d).filter((x) => /^health\..*\.one$/.test(x))) expect(d).toHaveProperty(key.replace(/\.one$/, '.other'));
  });
});

describe('findingText', () => {
  const findings = checkHealth(bad, NOW).findings;
  it('the sample doc covers every rule', () => {
    expect(new Set(findings.map((f) => f.ruleId))).toEqual(new Set(RULES.map((r) => r.id)));
  });
  it('translates every finding in both languages, leaving no placeholder or raw key', () => {
    for (const lang of ['es', 'en'] as const) for (const f of findings) {
      const s = findingText(lang, f);
      expect(s, f.ruleId).not.toMatch(/\{\w+\}|^health\.|undefined/);
      expect(s.length).toBeGreaterThan(10);
    }
  });
  it('plural and params', () => {
    const q = (total: number, withNumbers: number) => ({ ruleId: 'quantified-bullets', severity: 'info' as const, ref: { section: '*' }, params: { ratio: withNumbers / total, total, withNumbers } });
    expect(findingText('en', q(1, 0))).toContain('0 of 1 bullet includes');
    expect(findingText('es', q(4, 1))).toBe('1 de 4 viñetas incluyen una cifra (25 %). Si tienes datos reales, añádelos.');
    const gap = (months: number) => ({ ruleId: 'reverse-chronological', severity: 'info' as const, ref: { section: 'Experiencia', entry: 1 }, params: { problem: 'gap', months } });
    expect(findingText('en', gap(8))).toContain('8 months');
  });
  it('findingWhere is 1-based and skips pseudo-sections', () => {
    expect(findingWhere({ ruleId: 'x', severity: 'warn', ref: { section: 'Experiencia', entry: 1, bullet: 0 }, params: {} })).toBe('Experiencia · #2 · #1');
    expect(findingWhere({ ruleId: 'x', severity: 'info', ref: { section: '*' }, params: {} })).toBe('');
  });
});
