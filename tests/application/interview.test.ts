import { describe, it, expect } from 'vitest';
import { buildQuestions, applyAnswer } from '@/application/interview';
import { openStore } from '@/adapters/sqlite/db';
import type { Fact } from '@/domain/types';
import type { Finding } from '@/domain/consistency';

const f = (id: string, type: Fact['type'], status: Fact['status'], extra: Partial<Fact> = {}): Fact =>
  ({ id, type, text: id, source: 's', status, tags: [], ...extra });

describe('buildQuestions', () => {
  const facts = [
    f('sk', 'skill', 'unverified'),
    f('r1', 'role', 'confirmed'),
    f('r2', 'role', 'confirmed'),
    f('m2', 'metric', 'confirmed', { parentId: 'r2' }),
    f('p1', 'project', 'confirmed'),
    f('g', 'role', 'gap'),
  ];
  const findings: Finding[] = [{ kind: 'overlap', factIds: ['r1', 'r2'], message: 'overlap' }];
  const qs = buildQuestions(facts, findings);
  it('one question per rule', () => {
    expect(qs.filter((q) => q.kind === 'confirm').map((q) => q.factId)).toEqual(['sk']);
    expect(qs.filter((q) => q.kind === 'metric').map((q) => q.factId).sort()).toEqual(['p1', 'r1']);
    expect(qs.filter((q) => q.kind === 'consistency')).toHaveLength(1);
    expect(qs).toHaveLength(4);
  });
  it('ids are kind:factId', () => {
    expect(qs.find((q) => q.kind === 'confirm')!.id).toBe('confirm:sk');
  });
});

describe('applyAnswer', () => {
  const setup = () => {
    const store = openStore(':memory:');
    store.facts.upsertMany([f('sk', 'skill', 'unverified'), f('r1', 'role', 'confirmed')]);
    return store;
  };
  const q = (kind: 'confirm' | 'metric', factId: string) => ({ id: `${kind}:${factId}`, factId, kind, prompt: '' });
  it('confirm', () => {
    const s = setup();
    applyAnswer(s, q('confirm', 'sk'), { questionId: 'confirm:sk', action: 'confirm' });
    expect(s.facts.get('sk')!.status).toBe('confirmed');
  });
  it('reject -> gap', () => {
    const s = setup();
    applyAnswer(s, q('confirm', 'sk'), { questionId: 'confirm:sk', action: 'reject' });
    expect(s.facts.get('sk')!.status).toBe('gap');
  });
  it('edit updates text then confirms', () => {
    const s = setup();
    applyAnswer(s, q('confirm', 'sk'), { questionId: 'confirm:sk', action: 'edit', text: 'Next.js basics' });
    expect(s.facts.get('sk')).toMatchObject({ text: 'Next.js basics', status: 'confirmed' });
  });
  it('metric edit inserts a confirmed metric child', () => {
    const s = setup();
    applyAnswer(s, q('metric', 'r1'), { questionId: 'metric:r1', action: 'edit', text: '30% faster' });
    const m = s.facts.all().find((x) => x.type === 'metric')!;
    expect(m).toMatchObject({ text: '30% faster', status: 'confirmed', parentId: 'r1' });
    expect(buildQuestions(s.facts.all(), []).some((x) => x.kind === 'metric')).toBe(false);
  });
});
