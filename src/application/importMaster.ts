import { createHash } from 'node:crypto';
import { statusFromSource } from '../domain/statusRules';
import { cleanMarkers, overlapsFlagged, parseMasterMarkers } from '../domain/masterMarkers';
import type { Fact, FactStatus, FactType } from '../domain/types';
import type { LlmPort, Store } from './ports';

export const factId = (type: FactType, text: string): string =>
  createHash('sha1').update(`${type}|${text.trim().toLowerCase().replace(/\s+/g, ' ')}`).digest('hex').slice(0, 12);

export async function importMaster(
  deps: { llm: LlmPort; store: Store }, markdown: string,
): Promise<{ added: number; kept: number }> {
  const { profile, facts } = await deps.llm.extractMaster(markdown);
  deps.store.profile.set(profile);
  const roleIds = new Map(facts.filter((f) => f.type === 'role').map((f) => [f.text, factId('role', cleanMarkers(f.text))]));
  // Status must not depend on LLM fidelity: markers come from the markdown itself; we only ever demote.
  const { gapItems, flagged } = parseMasterMarkers(markdown);
  const statusOf = (section: string, text: string): FactStatus => {
    const s = statusFromSource(section, text);
    if (s === 'gap' || gapItems.some((g) => overlapsFlagged(text, g.text))) return 'gap';
    return s === 'unverified' || flagged.some((g) => overlapsFlagged(text, g.text)) ? 'unverified' : 'confirmed';
  };
  const flaggedType = (section: string): FactType =>
    /habilidad|skill/i.test(section) ? 'skill' : /educaci/i.test(section) ? 'education' : /certific/i.test(section) ? 'certification' : 'achievement';
  const extra = [
    ...gapItems.filter((g) => !facts.some((e) => overlapsFlagged(e.text, g.text)))
      .map((g) => ({ type: 'skill' as FactType, text: g.text, section: g.section, status: 'gap' as FactStatus })),
    ...flagged.filter((g) => !facts.some((e) => overlapsFlagged(e.text, g.text)))
      .map((g) => ({ type: flaggedType(g.section), text: g.text, section: g.section, status: 'unverified' as FactStatus })),
  ];
  const fresh: Fact[] = [];
  let kept = 0;
  for (const e of facts) {
    const text = cleanMarkers(e.text);
    const id = factId(e.type, text);
    if (deps.store.facts.get(id)) { kept++; continue; }
    fresh.push({
      id, type: e.type, text, source: e.section, status: statusOf(e.section, e.text), tags: e.tags,
      ...(e.period ? { period: e.period } : {}),
      ...(e.parentText && roleIds.has(e.parentText) ? { parentId: roleIds.get(e.parentText) } : {}),
    });
  }
  for (const x of extra) {
    const text = cleanMarkers(x.text);
    const id = factId(x.type, text);
    if (deps.store.facts.get(id) || fresh.some((f) => f.id === id)) { kept++; continue; }
    fresh.push({ id, type: x.type, text, source: x.section, status: x.status, tags: [] });
  }
  deps.store.facts.upsertMany(fresh);
  return { added: fresh.length, kept };
}
