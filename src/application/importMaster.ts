import { createHash } from 'node:crypto';
import { statusFromSource } from '../domain/statusRules';
import type { Fact, FactType } from '../domain/types';
import type { LlmPort, Store } from './ports';

export const factId = (type: FactType, text: string): string =>
  createHash('sha1').update(`${type}|${text.trim().toLowerCase().replace(/\s+/g, ' ')}`).digest('hex').slice(0, 12);

export async function importMaster(
  deps: { llm: LlmPort; store: Store }, markdown: string,
): Promise<{ added: number; kept: number }> {
  const { profile, facts } = await deps.llm.extractMaster(markdown);
  deps.store.profile.set(profile);
  const roleIds = new Map(facts.filter((f) => f.type === 'role').map((f) => [f.text, factId('role', f.text)]));
  const fresh: Fact[] = [];
  let kept = 0;
  for (const e of facts) {
    const id = factId(e.type, e.text);
    if (deps.store.facts.get(id)) { kept++; continue; }
    fresh.push({
      id, type: e.type, text: e.text, source: e.section, status: statusFromSource(e.section, e.text), tags: e.tags,
      ...(e.period ? { period: e.period } : {}),
      ...(e.parentText && roleIds.has(e.parentText) ? { parentId: roleIds.get(e.parentText) } : {}),
    });
  }
  deps.store.facts.upsertMany(fresh);
  return { added: fresh.length, kept };
}
