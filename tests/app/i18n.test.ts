import { describe, it, expect } from 'vitest';
import { en, es, errorText, pluralize, promptText, translate, translatePlural } from '@/app/_lib/i18n';

describe('plurals', () => {
  it('pluralize picks one only for exactly 1 and fills {n}', () => {
    const f = { one: '{n} cosa', other: '{n} cosas' };
    expect([0, 1, 2, 11].map((n) => pluralize(n, f))).toEqual(['0 cosas', '1 cosa', '2 cosas', '11 cosas']);
  });
  it('dropped bullets read correctly in both languages', () => {
    expect(translatePlural('es', 'versions.dropped', 1)).toBe('1 viñeta descartada');
    expect(translatePlural('es', 'versions.dropped', 3)).toBe('3 viñetas descartadas');
    expect(translatePlural('en', 'versions.dropped', 1)).toBe('1 bullet dropped');
    expect(translatePlural('en', 'versions.dropped', 0)).toBe('0 bullets dropped');
  });
});
import { buildQuestions } from '@/application/interview';
import type { Fact } from '@/domain/types';

const fact = (id: string, type: Fact['type'], text: string, status: Fact['status'], start: string, end: string | null): Fact =>
  ({ id, type, text, source: 's', status, tags: [], period: { start, end } });

describe('interview prompts', () => {
  it('every prompt the API builds is localized', () => {
    const facts = [fact('a', 'role', 'Dev at Acme', 'confirmed', '2020-01', null), fact('b', 'role', 'Dev at Nexa', 'unverified', '2021-01', '2022-01')];
    const qs = buildQuestions(facts, [{ kind: 'overlap', factIds: ['a', 'b'], message: '"Dev at Acme" overlaps "Dev at Nexa"' }]);
    expect(new Set(qs.map((q) => q.kind))).toEqual(new Set(['confirm', 'metric', 'consistency']));
    for (const q of qs) {
      expect(promptText('es', q.prompt)).not.toBe(q.prompt);
      expect(promptText('es', q.prompt)).toContain('Dev at');
    }
    expect(promptText('es', 'free text')).toBe('free text');
  });
});

describe('i18n dictionaries', () => {
  it('es and en have exactly the same keys', () => {
    expect(Object.keys(en).sort()).toEqual(Object.keys(es).sort());
  });
  it('has no empty values', () => {
    for (const d of [es, en]) for (const [k, v] of Object.entries(d)) expect(v.trim(), k).not.toBe('');
  });
  it('same {placeholders} in both languages', () => {
    const ph = (s: string) => (s.match(/\{\w+\}/g) ?? []).sort();
    for (const k of Object.keys(es) as (keyof typeof es)[]) expect(ph(en[k]), k).toEqual(ph(es[k]));
  });
  it('error codes map to friendly text; unknown falls back; provider text stays neutral', () => {
    expect(errorText('es', 'OFFER_NOT_FOUND')).not.toContain('OFFER_NOT_FOUND');
    expect(errorText('en', 'WHATEVER')).toBe(en['err.UNKNOWN']);
    for (const l of ['es', 'en'] as const) expect(errorText(l, 'LLM_NOT_CONFIGURED')).not.toMatch(/openrouter|anthropic/i);
  });
  it('translate fills placeholders', () => {
    expect(translate('es', 'common.loading')).toBe('Cargando…');
  });
});
