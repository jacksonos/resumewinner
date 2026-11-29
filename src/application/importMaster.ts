import { createHash } from 'node:crypto';
import { normalizePeriod } from '../domain/period';
import { statusFromSource } from '../domain/statusRules';
import { cleanMarkers, overlapsFlagged, parseMasterMarkers } from '../domain/masterMarkers';
import { isEducationLike, isUnderEducationHeading, parentEntryOf, parseMasterStructure } from '../domain/masterStructure';
import type { Fact, FactStatus, FactType } from '../domain/types';
import type { ExtractedFact, LlmPort, Store } from './ports';

export const factId = (type: FactType, text: string): string =>
  createHash('sha1').update(`${type}|${text.trim().toLowerCase().replace(/\s+/g, ' ')}`).digest('hex').slice(0, 12);

export async function importMaster(
  deps: { llm: LlmPort; store: Store }, markdown: string,
): Promise<{ added: number; kept: number }> {
  const { profile, facts: raw } = await deps.llm.extractMaster(markdown);
  // The model does not always honour 'YYYY-MM' (e.g. year-only): normalize, and drop what cannot be read.
  const extracted: ExtractedFact[] = raw.map(({ period, ...e }) => { const p = normalizePeriod(period); return p ? { ...e, period: p } : e; });
  deps.store.profile.set(profile);
  // Roles/projects must not depend on LLM fidelity either: the type survives only if the text names a real heading/entry; else demote.
  // Per kind, and only when the markdown has parseable entries of that kind (unrecognized headings: trust the model).
  const { entries } = parseMasterStructure(markdown);
  const facts = extracted.map((e) =>
    // Any path: a role that sits under an education heading of the markdown is education (demotion only).
    e.type === 'role' && isUnderEducationHeading(markdown, e.text) ? { ...e, type: 'education' as FactType } :
    (e.type === 'role' || e.type === 'project') && entries.some((s) => s.kind === e.type) && !entries.some((s) => s.kind === e.type && overlapsFlagged(e.text, s.title))
      ? { ...e, type: 'achievement' as FactType }
      // Fallback path (no parseable role headings, model types kept): a "role" that reads as a degree is education.
      : e.type === 'role' && !entries.some((s) => s.kind === 'role') && isEducationLike(e.text) ? { ...e, type: 'education' as FactType } : e);
  const isParent = (t: FactType) => t === 'role' || t === 'project';
  const roleIds = new Map(facts.filter((f) => isParent(f.type)).map((f) => [f.text, factId(f.type, cleanMarkers(f.text))]));
  const parentOf = (text: string): string | undefined => {
    const at = parentEntryOf(markdown, entries, text);
    const p = at && facts.find((f) => f.type === at.kind && overlapsFlagged(f.text, at.title));
    return p ? factId(p.type, cleanMarkers(p.text)) : undefined;
  };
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
    const parentId = e.parentText && roleIds.has(e.parentText) ? roleIds.get(e.parentText) : isParent(e.type) ? undefined : parentOf(text);
    fresh.push({
      id, type: e.type, text, source: e.section, status: statusOf(e.section, e.text), tags: e.tags,
      ...(e.period ? { period: e.period } : {}),
      ...(parentId ? { parentId } : {}),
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
