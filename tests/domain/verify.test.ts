import { describe, it, expect } from 'vitest';
import { verifyBullet } from '@/domain/verify';
import type { Bullet, Fact } from '@/domain/types';

const fact = (id: string, text: string, status: Fact['status'] = 'confirmed'): Fact =>
  ({ id, type: 'achievement', text, source: 's', status, tags: [] });
const facts = (...f: Fact[]) => new Map(f.map((x) => [x.id, x]));
const b = (text: string, factIds: string[]): Bullet => ({ section: 'experience', text, factIds });

describe('verifyBullet', () => {
  it('ok when ids confirmed and numbers subset', () => {
    expect(verifyBullet(b('Redujo 30% los tiempos', ['a']), facts(fact('a', 'Reduced times by 30%')))).toEqual({ ok: true, reasons: [] });
  });
  it('unknown id', () => {
    expect(verifyBullet(b('x', ['zz']), facts()).reasons.join()).toContain('UNKNOWN_FACT');
  });
  it('unverified fact', () => {
    const r = verifyBullet(b('x', ['a']), facts(fact('a', 'x', 'unverified')));
    expect(r.ok).toBe(false);
    expect(r.reasons.join()).toContain('NOT_CONFIRMED');
  });
  it('number not in facts', () => {
    const r = verifyBullet(b('más de 4 años', ['a']), facts(fact('a', 'three years')));
    expect(r.reasons).toContain('NUMBER_NOT_IN_FACTS:4');
  });
  it('3 000 matches 3000, 3,5 matches 3.5', () => {
    expect(verifyBullet(b('3 000 usuarios', ['a']), facts(fact('a', '3000 users'))).ok).toBe(true);
    expect(verifyBullet(b('3,5 años', ['a']), facts(fact('a', '3.5 years'))).ok).toBe(true);
  });
  it('empty factIds', () => {
    expect(verifyBullet(b('x', []), facts()).reasons).toContain('NO_FACTS');
  });
});

describe('verifyBullet markers', () => {
  it('rejects marker text in a bullet', () => {
    const f = facts(fact('a', 'TDD'));
    for (const t of ['TDD (por confirmar)', 'TDD [VERIFICAR]']) {
      const r = verifyBullet(b(t, ['a']), f);
      expect(r.ok).toBe(false);
      expect(r.reasons).toContain('MARKER_IN_TEXT');
    }
  });
});
