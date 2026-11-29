import { describe, it, expect } from 'vitest';
import { importMaster, factId } from '@/application/importMaster';
import { openStore } from '@/adapters/sqlite/db';
import { buildQuestions } from '@/application/interview';
import { experienceMonths } from '@/domain/period';
import { FakeLlm } from '../fakes/fakeLlm';
import type { ExtractedFact } from '@/application/ports';

const profile = { name: 'Ana', headline: 'Dev', contactLine: 'x@y.z' };
const facts: ExtractedFact[] = [
  { type: 'role', text: 'Dev at Acme', section: 'Experiencia', period: { start: '2026-07', end: null }, tags: [] },
  { type: 'achievement', text: 'Built API', section: 'Experiencia', parentText: 'Dev at Acme', tags: ['api'] },
  { type: 'skill', text: 'Next.js [VERIFICAR]', section: 'Skills', tags: [] },
];
const setup = () => ({ store: openStore(':memory:'), llm: new FakeLlm({ master: { profile, facts } }) });
const MD = '## Experiencia\n### Dev at Acme\n- Built API\n## Skills\n- Next.js [VERIFICAR]';

describe('importMaster', () => {
  it('stores facts and profile with status rules and parent link', async () => {
    const d = setup();
    expect(await importMaster(d, MD)).toEqual({ added: 3, kept: 0 });
    expect(d.store.facts.all()).toHaveLength(3);
    expect(d.store.profile.get()).toEqual(profile);
    const role = d.store.facts.get(factId('role', 'Dev at Acme'))!;
    expect(d.store.facts.get(factId('achievement', 'Built API'))!.parentId).toBe(role.id);
    expect(d.store.facts.get(factId('skill', 'Next.js'))!.status).toBe('unverified');
  });
  it('is idempotent and keeps user-changed status', async () => {
    const d = setup();
    await importMaster(d, MD);
    const id = factId('skill', 'Next.js');
    d.store.facts.setStatus(id, 'gap');
    expect(await importMaster(d, MD)).toEqual({ added: 0, kept: 3 });
    expect(d.store.facts.all()).toHaveLength(3);
    expect(d.store.facts.get(id)!.status).toBe('gap');
  });
  describe('deterministic markers (LLM drops markers and gaps)', () => {
    const md = ['# Ana', '## Habilidades', '- Java 17', '- AWS S3 (por confirmar)', '## Educación', '- Next.js (curso) [VERIFICAR]',
      '## Brechas conocidas', '- .NET', '- Kafka'].join('\n');
    const lossy: ExtractedFact[] = [
      { type: 'skill', text: 'Java 17', section: 'Habilidades', tags: [] },
      { type: 'skill', text: 'Experiencia con AWS S3', section: 'Habilidades', tags: [] },
      { type: 'certification', text: 'Next.js (curso)', section: 'Educación', tags: [] },
      { type: 'skill', text: 'Kafka', section: 'Limitaciones', tags: [] }, // gap section reworded
    ];
    const mk = () => ({ store: openStore(':memory:'), llm: new FakeLlm({ master: { profile, facts: lossy } }) });
    const status = (d: ReturnType<typeof mk>, text: string) => d.store.facts.all().filter((f) => f.text.includes(text));

    it('demotes flagged claims, keeps gaps and unrelated facts right', async () => {
      const d = mk();
      await importMaster(d, md);
      expect(status(d, 'Java 17').map((f) => f.status)).toEqual(['confirmed']);
      expect(status(d, 'AWS S3').map((f) => f.status)).toEqual(['unverified']);
      expect(status(d, 'Next.js').map((f) => f.status)).toEqual(['unverified']);
      expect(status(d, 'Kafka').map((f) => f.status)).toEqual(['gap']);
      const net = status(d, '.NET');
      expect(net).toHaveLength(1);
      expect(net[0]).toMatchObject({ status: 'gap', type: 'skill', source: 'Brechas conocidas' });
    });
    it('adds missing flagged claims as unverified and is idempotent', async () => {
      const d = { store: openStore(':memory:'), llm: new FakeLlm({ master: { profile, facts: [lossy[0]] } }) };
      await importMaster(d, md);
      expect(d.store.facts.all().filter((f) => f.status === 'unverified').map((f) => [f.type, f.text]).sort())
        .toEqual([['education', 'Next.js (curso)'], ['skill', 'AWS S3']]);
      const n = d.store.facts.all().length;
      const id = d.store.facts.all().find((f) => f.text === 'AWS S3')!.id;
      d.store.facts.setStatus(id, 'confirmed');
      const r = await importMaster(d, md);
      expect(r.added).toBe(0);
      expect(d.store.facts.all()).toHaveLength(n);
      expect(d.store.facts.get(id)!.status).toBe('confirmed');
    });
  });
  it('factId normalizes text', () => {
    expect(factId('skill', ' C#  ')).toBe(factId('skill', 'c#'));
    expect(factId('skill', 'C#')).toHaveLength(12);
  });
});

describe('importMaster roles and projects come from the markdown structure', () => {
  const md = ['# Ana', '## Experiencia', '### Dev, Acme (2023-07 – 2025-10)', '- Built the API.', '- Fixed bugs.',
    '### Junior, Nexa (2022-02 – 2023-06)', '- Supported users.',
    '## Proyectos', '- **Agenda**: API de citas.', '- Docker para ejecutarla.', '### Tienda', '- Carrito de compras.',
    '## Habilidades', '- Java 17', '## Brechas conocidas', '- .NET', '## Educación', '- Next.js (curso) [VERIFICAR]'].join('\n');
  // the model labels every bullet as a role
  const bad: ExtractedFact[] = [
    { type: 'role', text: 'Dev, Acme', section: 'Experiencia', period: { start: '2023-07', end: '2025-10' }, tags: [] },
    { type: 'role', text: 'Built the API.', section: 'Experiencia', tags: [] },
    { type: 'role', text: 'Fixed bugs.', section: 'Experiencia', tags: [] },
    { type: 'role', text: 'Junior, Nexa', section: 'Experiencia', period: { start: '2022-02', end: '2023-06' }, tags: [] },
    { type: 'role', text: 'Supported users.', section: 'Experiencia', tags: [] },
    { type: 'project', text: 'Agenda', section: 'Proyectos', tags: [] },
    { type: 'project', text: 'Docker para ejecutarla.', section: 'Proyectos', tags: [] },
    { type: 'role', text: 'Tienda', section: 'Proyectos', tags: [] }, // heading project typed role: wrong kind, demoted
    { type: 'project', text: 'Carrito de compras.', section: 'Proyectos', tags: [] },
    { type: 'skill', text: 'Java 17', section: 'Habilidades', tags: [] },
  ];
  const mk = () => ({ store: openStore(':memory:'), llm: new FakeLlm({ master: { profile, facts: bad } }) });
  const ofType = (d: ReturnType<typeof mk>, t: string) => d.store.facts.all().filter((f) => f.type === t).map((f) => f.text).sort();

  it('keeps real roles and projects, demotes mislabeled bullets with the right parent', async () => {
    const d = mk();
    await importMaster(d, md);
    expect(ofType(d, 'role')).toEqual(['Dev, Acme', 'Junior, Nexa']);
    expect(ofType(d, 'project')).toEqual(['Agenda']);
    const parent = (text: string) => d.store.facts.all().find((f) => f.text === text)!;
    const id = (t: 'role' | 'project', text: string) => factId(t, text);
    expect(parent('Built the API.')).toMatchObject({ type: 'achievement', parentId: id('role', 'Dev, Acme') });
    expect(parent('Fixed bugs.').parentId).toBe(id('role', 'Dev, Acme'));
    expect(parent('Supported users.').parentId).toBe(id('role', 'Junior, Nexa'));
    expect(parent('Docker para ejecutarla.')).toMatchObject({ type: 'achievement', parentId: id('project', 'Agenda') });
    expect(parent('Tienda').type).toBe('achievement');
    expect(parent('Carrito de compras.').type).toBe('achievement');
    expect(parent('Java 17').parentId).toBeUndefined();
  });
  it('asks metric questions only for real roles and projects', async () => {
    const d = mk();
    await importMaster(d, md);
    const qs = buildQuestions(d.store.facts.all(), []).filter((q) => q.kind === 'metric');
    expect(qs).toHaveLength(3);
  });
  it('is idempotent and statuses still come from the markers and gaps', async () => {
    const d = mk();
    const first = await importMaster(d, md);
    const n = d.store.facts.all().length;
    expect(await importMaster(d, md)).toEqual({ added: 0, kept: first.added });
    expect(d.store.facts.all()).toHaveLength(n);
    const st = (t: string) => d.store.facts.all().find((f) => f.text.includes(t))!;
    expect(st('.NET').status).toBe('gap');
    expect(st('Next.js').status).toBe('unverified');
    expect(st('Dev, Acme').status).toBe('confirmed');
  });
});

describe('importMaster demotion needs parseable entries of that kind', () => {
  const llm: ExtractedFact[] = [
    { type: 'role', text: 'Dev, Acme', section: 'X', tags: [] },
    { type: 'role', text: 'Built the API.', section: 'X', tags: [] },
    { type: 'project', text: 'Agenda', section: 'Y', tags: [] },
    { type: 'project', text: 'Docker para ejecutarla.', section: 'Y', tags: [] },
  ];
  const types = async (md: string) => {
    const d = { store: openStore(':memory:'), llm: new FakeLlm({ master: { profile, facts: llm } }) };
    await importMaster(d, md);
    return Object.fromEntries(d.store.facts.all().map((f) => [f.text, f.type]));
  };
  it('unrecognized section names keep the model types', async () => {
    const t = await types('## Otros\n### Dev, Acme\n- Built the API.\n## Cosas\n- **Agenda**\n- Docker para ejecutarla.');
    expect(t).toEqual({ 'Dev, Acme': 'role', 'Built the API.': 'role', Agenda: 'project', 'Docker para ejecutarla.': 'project' });
  });
  it('recognized headings (including wider names) still demote', async () => {
    const t = await types('## Work History\n### Dev, Acme\n- Built the API.\n## Portafolio\n- **Agenda**\n- Docker para ejecutarla.');
    expect(t).toEqual({ 'Dev, Acme': 'role', 'Built the API.': 'achievement', Agenda: 'project', 'Docker para ejecutarla.': 'achievement' });
  });
  it('each kind is independent', async () => {
    const t = await types('## Experience\n### Dev, Acme\n- Built the API.\n## Cosas\n- **Agenda**\n- Docker para ejecutarla.');
    expect(t).toEqual({ 'Dev, Acme': 'role', 'Built the API.': 'achievement', Agenda: 'project', 'Docker para ejecutarla.': 'project' });
  });
});

describe('importMaster period normalization', () => {
  it('year-only periods become YYYY-MM, unreadable ones are dropped without inventing', async () => {
    const raw = [
      { type: 'role', text: 'Dev, Orbit Labs', section: 'X', period: { start: '2016', end: '2020' }, tags: [] },
      { type: 'role', text: 'Analyst, Fibra Co', section: 'X', period: { start: '2021-3', end: null }, tags: [] },
      { type: 'education', text: 'Graduated', section: 'X', period: { start: 'Aug 2015', end: 'Aug 2015' }, tags: [] },
    ] as unknown as ExtractedFact[];
    const d = { store: openStore(':memory:'), llm: new FakeLlm({ master: { profile, facts: raw } }) };
    await importMaster(d, 'Ana Rivera');
    const by = (t: string) => d.store.facts.all().find((f) => f.text === t)!;
    expect(by('Dev, Orbit Labs').period).toEqual({ start: '2016-01', end: '2020-12' });
    expect(by('Analyst, Fibra Co').period).toEqual({ start: '2021-03', end: null });
    expect(by('Graduated').period).toBeUndefined();
  });
});

describe('importMaster fallback: education typed as role', () => {
  const llm: ExtractedFact[] = [
    { type: 'role', text: 'Civil Engineering, Universidad de Fibra Co 2016 – 2020', section: 'X', tags: [] },
    { type: 'role', text: 'Bachelor of Science, Orbit Labs Institute', section: 'X', tags: [] },
    { type: 'role', text: 'Civil Engineer, Fibra Co', section: 'X', tags: [] },
    { type: 'role', text: 'Scrum Master, Orbit Labs', section: 'X', tags: [] },
  ];
  const run = async (md: string) => {
    const d = { store: openStore(':memory:'), llm: new FakeLlm({ master: { profile, facts: llm } }) };
    await importMaster(d, md);
    return Object.fromEntries(d.store.facts.all().map((f) => [f.text, f.type]));
  };
  it('degrades degree lines to education, keeps real job titles as roles', async () => {
    expect(await run('Ana Rivera\nsin encabezados')).toEqual({
      'Civil Engineering, Universidad de Fibra Co 2016 – 2020': 'education',
      'Bachelor of Science, Orbit Labs Institute': 'education',
      'Civil Engineer, Fibra Co': 'role',
      'Scrum Master, Orbit Labs': 'role',
    });
  });
  it('does not reclassify when the markdown has real role headings', async () => {
    const t = await run('## Experience\n### Civil Engineering, Universidad de Fibra Co 2016 – 2020\n### Bachelor of Science, Orbit Labs Institute\n### Civil Engineer, Fibra Co\n### Scrum Master, Orbit Labs');
    expect(Object.values(t).every((x) => x === 'role')).toBe(true);
  });
});

describe('importMaster: education by section heading', () => {
  const LINE = 'Civil Engineering & Project Administration, 2016 – 2020';
  const facts: ExtractedFact[] = [
    { type: 'role', text: LINE, section: 'X', period: { start: '2016', end: '2020' }, tags: [] },
    { type: 'role', text: 'Civil Engineer, Fibra Co', section: 'X', period: { start: '2021-06', end: '2026-11' }, tags: [] },
  ];
  const run = async (md: string) => {
    const d = { store: openStore(':memory:'), llm: new FakeLlm({ master: { profile, facts } }) };
    await importMaster(d, md);
    return d.store.facts.all();
  };
  const types = (all: { text: string; type: string }[]) => Object.fromEntries(all.map((f) => [f.text, f.type]));
  const WORK = '## EXPERIENCE\n- Civil Engineer, Fibra Co\n- Built a bridge model for 20 people.\n';

  it('(a) under EDUCATION it becomes education, the real job stays a role', async () => {
    const t = types(await run(`${WORK}## EDUCATION\n- ${LINE}\n`));
    expect(t[LINE]).toBe('education');
    expect(t['Civil Engineer, Fibra Co']).toBe('role');
  });
  it('(a2) also when the entry is itself a sub-heading of EDUCATION', async () => {
    expect(types(await run(`${WORK}## EDUCATION\n### ${LINE}\n- Thesis on bridges.\n`))[LINE]).toBe('education');
  });
  it('(b) the same literal line under EXPERIENCE stays a role', async () => {
    expect(types(await run(`## EXPERIENCE\n- ${LINE}\n- Civil Engineer, Fibra Co\n`))[LINE]).toBe('role');
  });
  it('(c) a real job under EXPERIENCE stays a role', async () => {
    expect(types(await run(`${WORK}## EDUCATION\n- ${LINE}\n`))['Civil Engineer, Fibra Co']).toBe('role');
  });
  it('(d) Spanish heading FORMACIÓN', async () => {
    expect(types(await run(`## EXPERIENCIA\n- Civil Engineer, Fibra Co\n## FORMACIÓN\n- ${LINE}\n`))[LINE]).toBe('education');
  });
  it('(e) no recognizable headings: nothing changes', async () => {
    expect(types(await run(`Ana Rivera\n${LINE}\nCivil Engineer, Fibra Co\n`))[LINE]).toBe('role');
  });
  it('(e2) ambiguous: the line in both sections is left alone', async () => {
    expect(types(await run(`## EDUCATION\n- ${LINE}\n## OTHER\n- ${LINE}\n`))[LINE]).toBe('role');
  });
  it('(f) experience months exclude the degree: about 66, not 126', async () => {
    const all = await run(`${WORK}## EDUCATION\n- ${LINE}\n`);
    expect(experienceMonths(all, '2026-11')).toBe(66);
  });
});

describe('importMaster marker cleaning', () => {
  const md = ['# Ana', '## Habilidades', '- AWS S3 (por confirmar)', '## Experiencia', '- TDD en algunos módulos, por confirmar.'].join('\n');
  const raw: ExtractedFact[] = [
    { type: 'skill', text: 'AWS S3 (por confirmar)', section: 'Habilidades', tags: [] },
    { type: 'achievement', text: 'TDD en algunos módulos, por confirmar.', section: 'Experiencia', tags: [] },
  ];
  const mk = () => ({ store: openStore(':memory:'), llm: new FakeLlm({ master: { profile, facts: raw } }) });
  it('stores cleaned text, status still unverified, stable ids, idempotent', async () => {
    const d = mk();
    await importMaster(d, md);
    const all = d.store.facts.all();
    expect(all.map((f) => f.text).sort()).toEqual(['AWS S3', 'TDD en algunos módulos.']);
    expect(all.map((f) => f.status)).toEqual(['unverified', 'unverified']);
    expect(d.store.facts.get(factId('skill', 'AWS S3'))).toBeDefined();
    expect(await importMaster(d, md)).toEqual({ added: 0, kept: 2 });
    expect(d.store.facts.all()).toHaveLength(2);
  });
  it('synthesized flagged facts are cleaned too', async () => {
    const d = { store: openStore(':memory:'), llm: new FakeLlm({ master: { profile, facts: [] } }) };
    await importMaster(d, md);
    expect(d.store.facts.all().map((f) => f.text).sort()).toEqual(['AWS S3', 'TDD en algunos módulos.']);
  });
});
