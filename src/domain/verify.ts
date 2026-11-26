import type { Bullet, Fact } from './types';

const nums = (s: string) =>
  (s.match(/\d+(?:[ .,]\d+)*/g) ?? []).map((n) => n.replace(/ /g, '').replace(/,/g, '.'));

export function verifyBullet(b: Bullet, facts: Map<string, Fact>): { ok: boolean; reasons: string[] } {
  const reasons: string[] = [];
  if (b.factIds.length === 0) reasons.push('NO_FACTS');
  const cited: Fact[] = [];
  for (const id of b.factIds) {
    const f = facts.get(id);
    if (!f) reasons.push(`UNKNOWN_FACT:${id}`);
    else if (f.status !== 'confirmed') reasons.push(`NOT_CONFIRMED:${id}`);
    else cited.push(f);
  }
  if (/\[VERIFICAR\]|por confirmar/i.test(b.text)) reasons.push('MARKER_IN_TEXT');
  const allowed = new Set(cited.flatMap((f) => nums(f.text)));
  for (const n of new Set(nums(b.text))) if (!allowed.has(n)) reasons.push(`NUMBER_NOT_IN_FACTS:${n}`);
  return { ok: reasons.length === 0, reasons };
}
