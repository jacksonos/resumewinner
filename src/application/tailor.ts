import { randomUUID } from 'node:crypto';
import { cleanMarkers } from '../domain/masterMarkers';
import { verifyBullet } from '../domain/verify';
import type { Bullet, Fact, Period } from '../domain/types';
import type { Entry, ResumeDoc } from '../domain/resumeDoc';
import type { LlmPort, ResumeVersion, Store } from './ports';

const HEADINGS = {
  es: { summary: 'Resumen', experience: 'Experiencia', project: 'Proyectos', education: 'Educación', certification: 'Certificaciones', skill: 'Habilidades', present: 'Actual' },
  en: { summary: 'Summary', experience: 'Experience', project: 'Projects', education: 'Education', certification: 'Certifications', skill: 'Skills', present: 'Present' },
};

const dateline = (p: Period | undefined, present: string) => (p ? `${p.start} – ${p.end ?? present}` : undefined);

export async function tailorResume(deps: { llm: LlmPort; store: Store }, offerId: string): Promise<ResumeVersion> {
  const { llm, store } = deps;
  const saved = store.offers.get(offerId);
  if (!saved) throw new Error('OFFER_NOT_FOUND');
  const profile = store.profile.get();
  if (!profile) throw new Error('NO_PROFILE');
  const { offer, fit } = saved;
  const h = HEADINGS[offer.language.toLowerCase().startsWith('en') ? 'en' : 'es'];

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
    for (const b of bs) {
      const v = verifyBullet(b, byId);
      if (v.ok) {
        const e = await llm.entails(b, b.factIds.map((id) => byId.get(id)!));
        if (!e.ok) { v.ok = false; v.reasons.push(...e.unsupported.map((u) => `UNSUPPORTED:${u}`)); }
      }
      if (v.ok) ok.push(b); else failed.push({ bullet: b, reasons: v.reasons });
    }
    return { ok, failed };
  };

  const base = { requirements: offer.requirements, facts: relevant, language: offer.language };
  const first = await check(await llm.writeBullets(base));
  let good = first.ok;
  let dropped = first.failed.map((f) => f.bullet);
  if (first.failed.length) {
    const retry = await check(await llm.writeBullets({ ...base, feedback: first.failed }));
    good = [...good, ...retry.ok];
    dropped = retry.failed.map((f) => f.bullet);
  }

  // assemble deterministically
  const entriesFor = (type: 'role' | 'project', section: 'experience' | 'project'): Entry[] =>
    confirmed
      .filter((f) => f.type === type)
      .sort((a, b) => (b.period?.start ?? '').localeCompare(a.period?.start ?? ''))
      .map((f) => ({
        title: cleanMarkers(f.text),
        dateline: dateline(f.period, h.present),
        bullets: good
          .filter((b) => b.section === section && (b.parentId ?? byId.get(b.factIds[0])?.parentId) === f.id)
          .map((b) => b.text),
      }))
      .filter((e) => type === 'role' || e.bullets.length > 0);
  const list = (type: Fact['type']) => confirmed.filter((f) => f.type === type).map((f) => cleanMarkers(f.text));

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
    doc: { name: profile.name, headline: profile.headline, contactLine: profile.contactLine, sections },
    factIds: [...used],
    dropped,
  };
  store.versions.save(version);
  return version;
}
