import { describe, it, expect } from 'vitest';
import { summarizeFacts } from '@/domain/factSummary';
import { importSummaryText } from '@/app/_lib/importSummary';
import type { Fact } from '@/domain/types';

const f = (type: Fact['type'], status: Fact['status'] = 'confirmed') => ({ type, status });

describe('summarizeFacts', () => {
  it('counts by type and facts to review', () => {
    expect(summarizeFacts([f('role'), f('role'), f('skill', 'unverified'), f('project'), f('skill', 'gap')])).toEqual({
      total: 5, byType: { role: 2, skill: 2, project: 1 }, toReview: 1,
    });
    expect(summarizeFacts([])).toEqual({ total: 0, byType: {}, toReview: 0 });
  });
});

describe('importSummaryText', () => {
  const s = summarizeFacts([f('role'), f('role'), f('project'), f('skill'), f('skill'), f('skill', 'unverified'), f('education')]);
  it('es with plurals and the review count', () => {
    expect(importSummaryText('es', s)).toBe('7 hechos en la bóveda: 2 puestos, 1 proyecto, 3 habilidades, 1 estudio. 1 por revisar.');
  });
  it('en with plurals and the review count', () => {
    expect(importSummaryText('en', s)).toBe('7 facts in the vault: 2 roles, 1 project, 3 skills, 1 education item. 1 to review.');
  });
  it('all confirmed, singular total', () => {
    expect(importSummaryText('en', summarizeFacts([f('skill')]))).toBe('1 fact in the vault: 1 skill. All confirmed.');
    expect(importSummaryText('es', summarizeFacts([f('skill')]))).toBe('1 hecho en la bóveda: 1 habilidad. Todos confirmados.');
  });
  it('an empty vault has no breakdown', () => {
    expect(importSummaryText('es', summarizeFacts([]))).toBe('0 hechos en la bóveda. Todos confirmados.');
  });
});
