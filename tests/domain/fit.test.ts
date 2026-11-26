import { describe, it, expect } from 'vitest';
import { computeFit } from '@/domain/fit';
import type { Fact, Mapping, Requirement } from '@/domain/types';

const fact = (id: string, status: Fact['status']): Fact =>
  ({ id, type: 'skill', text: id, source: 's', status, tags: [] });
const req = (id: string, kind: 'must' | 'nice'): Requirement => ({ id, text: id, kind, keywords: [] });
const map = (requirementId: string, coverage: Mapping['coverage'], factIds: string[]): Mapping =>
  ({ requirementId, coverage, factIds });

describe('computeFit', () => {
  const reqs = [req('A', 'must'), req('B', 'must'), req('C', 'nice')];
  const maps = [map('A', 'covered', ['f1']), map('B', 'covered', ['f2']), map('C', 'gap', [])];
  const facts = [fact('f1', 'confirmed'), fact('f2', 'unverified')];

  it('scores only confirmed facts; ceiling counts unverified', () => {
    const r = computeFit(reqs, maps, facts);
    expect(r.score).toBe(43);
    expect(r.ceiling).toBe(86);
    const b = r.items.find((i) => i.requirementId === 'B')!;
    expect(b.coverage).toBe('covered');
    expect(b.effective).toBe('gap');
  });
  it('partial counts 0.5', () => {
    expect(computeFit([req('A', 'must')], [map('A', 'partial', ['f1'])], facts).score).toBe(50);
  });
  it('missing mapping is a gap', () => {
    const r = computeFit([req('A', 'must')], [], facts);
    expect(r.score).toBe(0);
    expect(r.items[0].coverage).toBe('gap');
  });
  it('gap-status facts count for neither', () => {
    const r = computeFit([req('A', 'must')], [map('A', 'covered', ['g'])], [fact('g', 'gap')]);
    expect(r.score).toBe(0);
    expect(r.ceiling).toBe(0);
  });
  it('no requirements throws', () => {
    expect(() => computeFit([], [], [])).toThrow('NO_REQUIREMENTS');
  });
  it('is deterministic', () => {
    expect(computeFit(reqs, maps, facts)).toEqual(computeFit(reqs, maps, facts));
  });
});
