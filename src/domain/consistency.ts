import type { Fact } from './types';

export interface Finding { kind: 'overlap'|'years'; factIds: string[]; message: string }

const idx = (ym: string) => { const [y, m] = ym.split('-').map(Number); return y * 12 + m - 1; };

/** Role facts whose periods overlap another role's. */
export function findOverlaps(facts: Fact[], now: string): Finding[] {
  const roles = facts.filter((f) => f.type === 'role' && f.period);
  const out: Finding[] = [];
  for (let i = 0; i < roles.length; i++) {
    for (let j = i + 1; j < roles.length; j++) {
      const a = roles[i], b = roles[j];
      const [as, ae] = [idx(a.period!.start), idx(a.period!.end ?? now)];
      const [bs, be] = [idx(b.period!.start), idx(b.period!.end ?? now)];
      if (as <= be && bs <= ae)
        out.push({ kind: 'overlap', factIds: [a.id, b.id], message: `"${a.text}" overlaps "${b.text}"` });
    }
  }
  return out;
}
