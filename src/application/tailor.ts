import { randomUUID } from 'node:crypto';
import { cleanMarkers, normalize } from '../domain/masterMarkers';
import { verifyBullet } from '../domain/verify';
import { cleanRoleTitle, formatDateline } from '../domain/dateline';
import type { Bullet, Fact } from '../domain/types';
import type { Entry, ResumeDoc } from '../domain/resumeDoc';
import type { LlmPort, ResumeVersion, Store } from './ports';

const HEADINGS = {
  es: { summary: 'Resumen', experience: 'Experiencia', project: 'Proyectos', education: 'Educación', certification: 'Certificaciones', skill: 'Habilidades' },
  en: { summary: 'Summary', experience: 'Experience', project: 'Projects', education: 'Education', certification: 'Certifications', skill: 'Skills' },
};

const jaccard = (a: string, b: string) => {
  const x = new Set(a.split(' ')), y = new Set(b.split(' '));
  return [...x].filter((t) => y.has(t)).length / new Set([...x, ...y]).size;
};

const numbers = (s: string) => new Set(s.match(/\d+/g));
const subset = <T>(a: T[], b: T[]) => a.every((x) => b.includes(x));

/** |A∩B| / min(|A|,|B|) over token sets: high when the shorter text is contained in the longer. */
const overlapCoef = (a: string, b: string) => {
  const x = new Set(a.split(' ')), y = new Set(b.split(' '));
  return [...x].filter((t) => y.has(t)).length / Math.min(x.size, y.size);
};

/** Same evidence, reworded: equal fact sets and Jaccard >=0.5, or nested fact sets and overlap coefficient >=0.75, or the same numbers and Jaccard >=0.4. */
function sameEvidence(a: Bullet, b: Bullet): boolean {
  const [x, y] = [normalize(a.text), normalize(b.text)];
  const j = jaccard(x, y);
  const [ab, ba] = [subset(a.factIds, b.factIds), subset(b.factIds, a.factIds)];
  if (ab && ba && j >= 0.5) return true;
  if ((ab || ba) && overlapCoef(x, y) >= 0.75) return true;
  const [nx, ny] = [numbers(x), numbers(y)];
  return nx.size > 0 && nx.size === ny.size && [...nx].every((n) => ny.has(n)) && j >= 0.4;
}

/** One summary (most facts, first on ties); same section+parent bullets equal or >=0.8 Jaccard (first on ties), or same evidence (longer on ties), collapse to the one with more facts. */
function dedupeBullets(bs: Bullet[], parentOf: (b: Bullet) => string | undefined): Bullet[] {
  const kept: Bullet[] = [];
  for (const b of bs) {
    const key = (x: Bullet) => (x.section === 'summary' ? 'summary' : `${x.section}|${parentOf(x)}`);
    const near = (k: Bullet) => b.section === 'summary' || jaccard(normalize(k.text), normalize(b.text)) >= 0.8;
    const i = kept.findIndex((k) => key(k) === key(b) && (near(k) || sameEvidence(k, b)));
    if (i < 0) { kept.push(b); continue; }
    const k = kept[i];
    const longer = !near(k) && b.factIds.length === k.factIds.length && b.text.length > k.text.length;
    if (b.factIds.length > k.factIds.length || longer) kept[i] = b;
  }
  return kept;
}

/** Normalized-equal items collapse; an item contained (word-wise) in a longer one is dropped. */
function dedupeList(items: string[]): string[] {
  const n = items.map(normalize);
  return items.filter((_, i) =>
    n.findIndex((x) => x === n[i]) === i && !n.some((y) => y.length > n[i].length && ` ${y} `.includes(` ${n[i]} `)));
}


export interface TailorProgress { phase: 'selecting' | 'writing' | 'verifying' | 'assembling'; done: number; total: number }

export async function tailorResume(
  deps: { llm: LlmPort; store: Store },
  offerId: string,
  onProgress?: (p: TailorProgress) => void,
): Promise<ResumeVersion> {
  const { llm, store } = deps;
  const saved = store.offers.get(offerId);
  if (!saved) throw new Error('OFFER_NOT_FOUND');
  const profile = store.profile.get();
  if (!profile) throw new Error('NO_PROFILE');
  const { offer, fit } = saved;
  const lang = offer.language.toLowerCase().startsWith('en') ? 'en' : 'es';
  const h = HEADINGS[lang];

  let done = 0, total = 0;
  const emit = (phase: TailorProgress['phase']) => onProgress?.({ phase, done, total });

  emit('selecting');
  const all = store.facts.all();
  const byId = new Map(all.map((f) => [f.id, f]));
  const confirmed = all.filter((f) => f.status === 'confirmed');

  // confirmed facts relevant to covered/partial requirements, plus their parent roles
  const relevantIds = new Set<string>();
  for (const it of fit.items) {
    if (it.effective === 'gap') continue;
    for (const id of it.factIds) {
      const f = byId.get(id);
      if (f?.status !== 'confirmed') continue;
      relevantIds.add(id);
      if (f.parentId && byId.get(f.parentId)?.status === 'confirmed') relevantIds.add(f.parentId);
    }
  }
  const relevant = confirmed.filter((f) => relevantIds.has(f.id));

  const check = async (bs: Bullet[]) => {
    const ok: Bullet[] = [];
    const failed: { bullet: Bullet; reasons: string[] }[] = [];
    total += bs.length; // a retry batch grows the total; done never decreases
    emit('verifying');
    for (const b of bs) {
      const v = verifyBullet(b, byId);
      if (v.ok) {
        const e = await llm.entails(b, b.factIds.map((id) => byId.get(id)!));
        if (!e.ok) { v.ok = false; v.reasons.push(...e.unsupported.map((u) => `UNSUPPORTED: ${u}`)); }
      }
      if (v.ok) ok.push(b); else failed.push({ bullet: b, reasons: v.reasons });
      done++;
      emit('verifying');
    }
    return { ok, failed };
  };

  const base = { requirements: offer.requirements, facts: relevant, language: offer.language };
  emit('writing');
  const first = await check(await llm.writeBullets(base));
  let good = first.ok;
  let dropped = first.failed.map((f) => ({ ...f.bullet, reasons: f.reasons }));
  if (first.failed.length) {
    emit('writing');
    const retry = await check(await llm.writeBullets({ ...base, feedback: first.failed }));
    good = [...good, ...retry.ok];
    dropped = retry.failed.map((f) => ({ ...f.bullet, reasons: f.reasons }));
  }

  good = dedupeBullets(good, (b) => b.parentId ?? byId.get(b.factIds[0])?.parentId);

  emit('assembling');
  // assemble deterministically
  const entriesFor = (type: 'role' | 'project', section: 'experience' | 'project'): Entry[] =>
    confirmed
      .filter((f) => f.type === type)
      .sort((a, b) => (b.period?.start ?? '').localeCompare(a.period?.start ?? ''))
      .map((f) => ({
        title: cleanRoleTitle(cleanMarkers(f.text)),
        dateline: f.period ? formatDateline(f.period, lang) : undefined,
        bullets: good
          .filter((b) => b.section === section && (b.parentId ?? byId.get(b.factIds[0])?.parentId) === f.id)
          .map((b) => b.text),
      }))
      .filter((e) => type === 'role' || e.bullets.length > 0);
  const list = (type: Fact['type']) => dedupeList(confirmed.filter((f) => f.type === type).map((f) => cleanMarkers(f.text)));

  const summary = good.filter((b) => b.section === 'summary').map((b) => b.text).join(' ');
  const sections: ResumeDoc['sections'] = [];
  if (summary) sections.push({ heading: h.summary, paragraph: summary });
  const exp = entriesFor('role', 'experience');
  if (exp.length) sections.push({ heading: h.experience, entries: exp });
  const proj = entriesFor('project', 'project');
  if (proj.length) sections.push({ heading: h.project, entries: proj });
  for (const [type, heading] of [['education', h.education], ['certification', h.certification], ['skill', h.skill]] as const) {
    const items = list(type);
    if (items.length) sections.push({ heading, list: items });
  }

  const used = new Set(good.flatMap((b) => b.factIds));
  for (const f of confirmed) if (['education', 'certification', 'skill'].includes(f.type)) used.add(f.id);
  const version: ResumeVersion = {
    id: randomUUID(),
    offerId,
    createdAt: new Date().toISOString(),
    // No name means the extractor had no header block: its "headline" is body text (it repeated the summary), so it is not shown.
    doc: { name: profile.name, headline: profile.name.trim() ? profile.headline : '', contactLine: profile.contactLine, sections },
    factIds: [...used],
    dropped,
  };
  store.versions.save(version);
  return version;
}
