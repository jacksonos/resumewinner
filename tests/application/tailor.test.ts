import { describe, it, expect } from 'vitest';
import { tailorResume } from '@/application/tailor';
import { openStore } from '@/adapters/sqlite/db';
import { FakeLlm } from '../fakes/fakeLlm';
import type { Bullet, Fact } from '@/domain/types';

const fact = (id: string, type: Fact['type'], text: string, status: Fact['status'] = 'confirmed', extra: Partial<Fact> = {}): Fact =>
  ({ id, type, text, source: 's', status, tags: [], ...extra });

function setup() {
  const store = openStore(':memory:');
  store.profile.set({ name: 'Ana', headline: 'Dev', contactLine: 'm@x.io' });
  store.facts.upsertMany([
    fact('old', 'role', 'Dev at Nexa', 'confirmed', { period: { start: '2021-12', end: '2022-12' } }),
    fact('new', 'role', 'Dev at Acme', 'confirmed', { period: { start: '2026-07', end: null } }),
    fact('a1', 'achievement', 'Built API for 3000 users', 'confirmed', { parentId: 'new' }),
    fact('a2', 'achievement', 'Led Secret Rewrite', 'unverified', { parentId: 'new' }),
    fact('s1', 'skill', 'C#'),
    fact('s2', 'skill', 'Next.js', 'unverified'),
    fact('e1', 'education', 'BSc Systems'),
    fact('c1', 'certification', 'AZ-900'),
    fact('g1', 'skill', 'Java 25', 'gap'),
  ]);
  const req = { id: 'r1', text: 'APIs', kind: 'must' as const, keywords: [] };
  store.offers.save({ id: 'o1', title: 'Dev', company: 'Co', language: 'es', raw: 'raw', requirements: [req] },
    { items: [{ requirementId: 'r1', coverage: 'covered', factIds: ['a1'], effective: 'covered' }], score: 100, ceiling: 100 });
  return store;
}
const good: Bullet = { section: 'experience', parentId: 'new', text: 'Built API for 3000 users', factIds: ['a1'] };
const bullets = (b: Bullet[]) => new FakeLlm({ bullets: b });

describe('tailorResume', () => {
  it('places verified bullets under the role, roles ordered by period desc', async () => {
    const store = setup();
    const v = await tailorResume({ llm: bullets([good]), store }, 'o1');
    const exp = v.doc.sections.find((s) => s.heading === 'Experiencia')!;
    expect(exp.entries!.map((e) => e.title)).toEqual(['Dev at Acme', 'Dev at Nexa']);
    expect(exp.entries![0].bullets).toEqual([good.text]);
    expect(store.versions.get(v.id)).toEqual(v);
    expect(v.factIds).toContain('a1');
  });
  it('a profile without a name does not show its headline', async () => {
    const store = setup();
    store.profile.set({ name: '', headline: 'Summary text that is not a headline', contactLine: '' });
    const v = await tailorResume({ llm: bullets([good]), store }, 'o1');
    expect(v.doc.headline).toBe('');
    store.profile.set({ name: 'Ana Rivera', headline: 'Dev', contactLine: '' });
    expect((await tailorResume({ llm: bullets([good]), store }, 'o1')).doc.headline).toBe('Dev');
  });
  it('datelines are readable in the CV language and role titles carry no dates', async () => {
    const store = setup();
    store.facts.upsertMany([fact('dirty', 'role', 'Orbit Labs, Santiago -- Dec 2024 - Apr 2025 | Analyst', 'confirmed', { period: { start: '2024-12', end: '2025-04' } })]);
    const es = await tailorResume({ llm: bullets([good]), store }, 'o1');
    const entries = es.doc.sections.find((s) => s.heading === 'Experiencia')!.entries!;
    expect(entries.map((e) => e.dateline)).toEqual(['jul. 2026 – actualidad', 'dic. 2024 – abr. 2025', 'dic. 2021 – dic. 2022']);
    expect(entries.map((e) => e.title)).toContain('Orbit Labs, Santiago — Analyst');
    const saved = store.offers.get('o1')!;
    store.offers.save({ ...saved.offer, language: 'en' }, saved.fit);
    const en = await tailorResume({ llm: bullets([good]), store }, 'o1');
    expect(en.doc.sections.find((s) => s.heading === 'Experience')!.entries!.map((e) => e.dateline)).toEqual(['Jul 2026 – Present', 'Dec 2024 – Apr 2025', 'Dec 2021 – Dec 2022']);
    expect(store.facts.get('dirty')!.text).toContain('Dec 2024'); // the stored fact is untouched
  });
  it('drops a bullet citing an unverified fact after one retry with feedback', async () => {
    const store = setup();
    const bad: Bullet = { section: 'experience', parentId: 'new', text: 'Led Secret Rewrite', factIds: ['a2'] };
    const llm = bullets([good, bad]);
    const v = await tailorResume({ llm, store }, 'o1');
    const writes = llm.calls.filter((c) => c.method === 'writeBullets');
    expect(writes).toHaveLength(2);
    const fb = (writes[1].args[0] as { feedback: { bullet: Bullet; reasons: string[] }[] }).feedback;
    expect(fb[0].bullet).toEqual(bad);
    expect(fb[0].reasons.join()).toContain('NOT_CONFIRMED');
    expect(v.dropped).toEqual([{ ...bad, reasons: ['NOT_CONFIRMED:a2'] }]);
    expect(JSON.stringify(v.doc)).not.toContain('Secret Rewrite');
  });
  it('a retry that fixes the bullet keeps it', async () => {
    const store = setup();
    const bad: Bullet = { ...good, text: 'Built API for 9000 users' };
    const llm = new FakeLlm({ bullets: (i) => (i.feedback ? [good] : [bad]) });
    const v = await tailorResume({ llm, store }, 'o1');
    expect(v.dropped).toEqual([]);
    expect(JSON.stringify(v.doc)).toContain(good.text);
  });
  it('drops a bullet that passes the verifier but fails entailment', async () => {
    const store = setup();
    const llm = new FakeLlm({ bullets: [good], entails: () => ({ ok: false, unsupported: ['claim'] }) });
    const v = await tailorResume({ llm, store }, 'o1');
    expect(v.dropped).toEqual([{ ...good, reasons: ['UNSUPPORTED: claim'] }]);
    expect(JSON.stringify(v.doc)).not.toContain(good.text);
  });
  it('renders education, certs and skills from confirmed facts only', async () => {
    const store = setup();
    const v = await tailorResume({ llm: bullets([good]), store }, 'o1');
    const s = JSON.stringify(v.doc);
    for (const t of ['BSc Systems', 'AZ-900', 'C#']) expect(s).toContain(t);
    for (const t of ['Next.js', 'Java 25', 'Secret Rewrite']) expect(s).not.toContain(t);
  });
  it('a summary bullet with a number absent from facts never reaches the doc', async () => {
    const store = setup();
    const sum: Bullet = { section: 'summary', text: 'Dev con 4+ años de experiencia', factIds: ['new'] };
    const v = await tailorResume({ llm: bullets([sum]), store }, 'o1');
    expect(JSON.stringify(v.doc)).not.toContain('4+');
    expect(v.dropped).toEqual([{ ...sum, reasons: ['NUMBER_NOT_IN_FACTS:4'] }]);
  });
});

describe('tailorResume dedupe', () => {
  const run = async (b: Bullet[]) => tailorResume({ llm: bullets(b), store: setup() }, 'o1');
  const expBullets = (v: Awaited<ReturnType<typeof run>>) =>
    v.doc.sections.find((s) => s.heading === 'Experiencia')!.entries![0].bullets;

  it('collapses duplicate bullets under the same role, keeping the one with more facts', async () => {
    const dup = { ...good, text: 'Built the API for 3000 users!', factIds: ['a1', 'new'] };
    const v = await run([good, dup]);
    expect(expBullets(v)).toEqual([dup.text]);
    expect(v.dropped).toEqual([]);
  });
  it('collapses near-duplicates by token overlap', async () => {
    const near: Bullet = { ...good, text: 'Built API for 3000 users today' };
    expect(expBullets(await run([good, near]))).toEqual([good.text]);
  });
  it('keeps distinct bullets', async () => {
    const other: Bullet = { ...good, text: 'Mentored two juniors', factIds: ['new'] };
    expect(expBullets(await run([good, other]))).toEqual([good.text, other.text]);
  });
  describe('reworded bullets with the same evidence', () => {
    const withFacts = () => {
      const store = setup();
      store.facts.upsertMany([
        fact('p1', 'achievement', 'Endpoint de reportes: respuesta de 8 s a 3 s', 'confirmed', { parentId: 'new' }),
        fact('p2', 'achievement', 'Servicios REST con Java 17 y Spring Boot', 'confirmed', { parentId: 'new' }),
        fact('p3', 'achievement', 'Cache de reportes: respuesta de 5 s a 1 s', 'confirmed', { parentId: 'new' }),
      ]);
      return store;
    };
    const b = (text: string, factIds: string[]): Bullet => ({ section: 'experience', parentId: 'new', text, factIds });
    const runWith = async (bs: Bullet[]) => {
      const v = await tailorResume({ llm: bullets(bs), store: withFacts() }, 'o1');
      return v.doc.sections.find((s) => s.heading === 'Experiencia')!.entries![0].bullets;
    };
    const a1 = b('Mejora de rendimiento en un endpoint de reportes, reduciendo el tiempo de respuesta de 8 s a 3 s.', ['p1']);
    const a2 = b('Reducción del tiempo de respuesta de un endpoint de reportes de 8 s a 3 s.', ['p1']);
    const r1 = b('Desarrollo de servicios REST con Java 17 y Spring Boot, aplicando TDD en algunos módulos.', ['p2']);
    const r2 = b('Desarrollo de servicios REST con Java 17 y Spring Boot.', ['p2']);

    it('collapses the same numbers pair, keeping the longer on a tie', async () => {
      expect(await runWith([a1, a2])).toEqual([a1.text]);
      expect(await runWith([a2, a1])).toEqual([a1.text]);
    });
    it('collapses nested fact sets with high overlap, keeping the longer on a tie', async () => {
      expect(await runWith([r1, r2])).toEqual([r1.text]);
      expect(await runWith([r2, r1])).toEqual([r1.text]);
    });
    it('collapses a strict subset bullet by overlap coefficient, keeping the one citing more facts', async () => {
      const store = withFacts();
      store.facts.upsertMany([
        fact('u1', 'achievement', 'Algunas pantallas con React', 'confirmed', { parentId: 'new' }),
        fact('u2', 'achievement', 'Corrección de errores y soporte a usuarios', 'confirmed', { parentId: 'new' }),
      ]);
      const A = b('Desarrollé algunas pantallas con React y realicé corrección de errores y soporte a usuarios.', ['u1', 'u2']);
      const B = b('Desarrollo de algunas pantallas con React.', ['u1']);
      for (const order of [[A, B], [B, A]]) {
        const v = await tailorResume({ llm: bullets(order), store }, 'o1');
        expect(v.doc.sections.find((s) => s.heading === 'Experiencia')!.entries![0].bullets).toEqual([A.text]);
      }
    });
    it('keeps bullets sharing one fact but describing different things', async () => {
      const A = b('Desarrollo de servicios REST con Java 17 y Spring Boot en el equipo de pagos y facturación.', ['p2', 'new']);
      const B = b('Liderazgo del equipo.', ['new']);
      expect(await runWith([A, B])).toEqual([A.text, B.text]);
    });
    it('keeps the bullet citing more facts', async () => {
      const more = b('Desarrollo de servicios REST con Java 17.', ['p2', 'new']);
      expect(await runWith([r1, more])).toEqual([more.text]);
    });
    it('keeps clearly distinct bullets (other facts, other numbers)', async () => {
      const other = b('Reducción del tiempo de respuesta de un endpoint de reportes de 5 s a 1 s.', ['p3']);
      expect(await runWith([a1, other, r2])).toEqual([a1.text, other.text, r2.text]);
    });
  });
  it('keeps one summary paragraph, the one citing most facts (ties: first)', async () => {
    const s1: Bullet = { section: 'summary', text: 'Dev backend', factIds: ['new'] };
    const s2: Bullet = { section: 'summary', text: 'Ingeniero de APIs', factIds: ['new', 'a1'] };
    const s3: Bullet = { section: 'summary', text: 'Otro resumen', factIds: ['new', 'a1'] };
    const v = await run([s1, s2, s3]);
    expect(v.doc.sections.find((s) => s.heading === 'Resumen')!.paragraph).toBe(s2.text);
  });
  it('dedupes skills by normalized text and drops items contained in longer ones', async () => {
    const store = setup();
    store.facts.upsertMany([
      fact('s3', 'skill', 'Git'), fact('s4', 'skill', 'git.'), fact('s5', 'skill', 'JUnit'), fact('s6', 'skill', 'JUnit (pruebas básicas)'),
    ]);
    const v = await tailorResume({ llm: bullets([good]), store }, 'o1');
    expect(v.doc.sections.find((s) => s.heading === 'Habilidades')!.list!.sort()).toEqual(['C#', 'Git', 'JUnit (pruebas básicas)']);
  });
});

describe('tailorResume dropped reasons', () => {
  it('keeps the last attempt reasons and does not count removed duplicates as dropped', async () => {
    const store = setup();
    const bad: Bullet = { ...good, text: 'Built API for 9000 users' };
    const llm = new FakeLlm({ bullets: (i) => (i.feedback ? [good, { ...good, text: 'Built API for 3000 users!' }, bad] : [bad]) });
    const v = await tailorResume({ llm, store }, 'o1');
    expect(v.dropped).toEqual([{ ...bad, reasons: ['NUMBER_NOT_IN_FACTS:9000'] }]);
    expect(store.versions.get(v.id)!.dropped).toEqual(v.dropped);
  });
});

describe('tailorResume onProgress', () => {
  const run = async (llm: FakeLlm) => {
    const seen: { phase: string; done: number; total: number }[] = [];
    await tailorResume({ llm, store: setup() }, 'o1', (p) => seen.push(p));
    return seen;
  };
  it('reports phases in order with done/total per verified bullet', async () => {
    const seen = await run(bullets([good, { ...good, text: 'Built API for 3000 users!' }]));
    const phases = seen.map((p) => p.phase).filter((p, i, a) => p !== a[i - 1]);
    expect(phases).toEqual(['selecting', 'writing', 'verifying', 'assembling']);
    const ver = seen.filter((p) => p.phase === 'verifying');
    expect(ver.map((p) => p.done)).toEqual([0, 1, 2]);
    expect(ver.every((p) => p.total === 2)).toBe(true);
  });
  it('done and total never decrease across a retry', async () => {
    const bad: Bullet = { ...good, text: 'Built API for 9000 users' };
    const seen = await run(new FakeLlm({ bullets: (i) => (i.feedback ? [good] : [bad]) }));
    for (let i = 1; i < seen.length; i++) {
      expect(seen[i].done).toBeGreaterThanOrEqual(seen[i - 1].done);
      expect(seen[i].total).toBeGreaterThanOrEqual(seen[i - 1].total);
    }
    expect(seen.at(-1)).toMatchObject({ phase: 'assembling', done: 2, total: 2 });
  });
});
