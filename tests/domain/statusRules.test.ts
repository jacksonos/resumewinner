import { describe, it, expect } from 'vitest';
import { statusFromSource } from '@/domain/statusRules';

describe('statusFromSource', () => {
  it('gap section', () => {
    expect(statusFromSource('Brechas', 'x')).toBe('gap');
    expect(statusFromSource('Known gaps', 'x')).toBe('gap');
  });
  it('unverified markers', () => {
    expect(statusFromSource('Skills', 'Next.js [VERIFICAR]')).toBe('unverified');
    expect(statusFromSource('Skills', 'Java 25 Por Confirmar')).toBe('unverified');
  });
  it('default confirmed', () => {
    expect(statusFromSource('Skills', 'C#')).toBe('confirmed');
  });
});
