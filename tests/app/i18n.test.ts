import { describe, it, expect } from 'vitest';
import { en, es, errorText, translate } from '@/app/_lib/i18n';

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
