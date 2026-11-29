import { describe, it, expect } from 'vitest';
import { cleanRoleTitle, formatDateline } from '@/domain/dateline';
import { checkHealth } from '@/domain/health/check';
import type { ResumeDoc } from '@/domain/resumeDoc';

describe('formatDateline', () => {
  it('en and es, with present', () => {
    expect(formatDateline({ start: '2024-12', end: '2025-04' }, 'en')).toBe('Dec 2024 – Apr 2025');
    expect(formatDateline({ start: '2024-12', end: '2025-04' }, 'es')).toBe('dic. 2024 – abr. 2025');
    expect(formatDateline({ start: '2026-07', end: null }, 'en')).toBe('Jul 2026 – Present');
    expect(formatDateline({ start: '2026-07', end: null }, 'es')).toBe('jul. 2026 – actualidad');
  });
  it('round trip: Health reads every month in both languages, no unparseable', () => {
    for (const lang of ['es', 'en'] as const) {
      const entries = [12, 11, 10, 9, 8, 7, 6, 5, 4, 3, 2, 1].map((m, i) => ({
        title: 'Dev — Orbit Labs', dateline: formatDateline({ start: `${2020 + (11 - i)}-${String(m).padStart(2, '0')}`, end: i === 0 ? null : `${2020 + (11 - i)}-${String(m).padStart(2, '0')}` }, lang), bullets: [],
      }));
      const doc: ResumeDoc = { name: 'Ana Rivera', headline: '', contactLine: '', sections: [{ heading: 'Experience', entries }] };
      const f = checkHealth(doc, new Date('2036-06-01T00:00:00Z')).findings.filter((x) => x.ruleId === 'reverse-chronological' && x.params.problem === 'unparseable');
      expect(f, lang).toEqual([]);
    }
  });
});

describe('cleanRoleTitle', () => {
  it('removes date ranges and Present, keeps the rest', () => {
    expect(cleanRoleTitle('Orbit Labs, Santiago -- Dec 2024 - Apr 2025 | Software Engineer -- TS, React')).toBe('Orbit Labs, Santiago — Software Engineer — TS, React');
    expect(cleanRoleTitle('Developer — Fibra Co (2019-2024)')).toBe('Developer — Fibra Co');
    expect(cleanRoleTitle('Analyst, Fibra Co, Jul 2026 – Present')).toBe('Analyst, Fibra Co');
    expect(cleanRoleTitle('Dev - Orbit Labs 2024-12 – 2025-04')).toBe('Dev — Orbit Labs');
    expect(cleanRoleTitle('Dev, Orbit Labs ene. 2024 – actualidad')).toBe('Dev, Orbit Labs');
  });
  it('a clean title is untouched, including hyphens and bare years', () => {
    for (const t of ['Software Engineer — Orbit Labs', 'Dev - Fibra Co', 'Dev, Orbit Labs', 'Tienda 2020', 'Dev at Acme']) expect(cleanRoleTitle(t)).toBe(t);
  });
});
