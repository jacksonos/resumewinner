import { describe, it, expect, beforeEach, afterEach } from 'vitest';
import { mkdtempSync, rmSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { openStore } from '@/adapters/sqlite/db';
import { createAnthropicLlm } from '@/adapters/anthropicLlm';
import { setDepsForTests, type Deps } from '@/composition';
import { factId } from '@/application/importMaster';
import { FakeLlm, type Canned } from '../fakes/fakeLlm';
import { POST as importPost } from '@/app/api/import/route';
import { GET as factsGet } from '@/app/api/facts/route';
import { PATCH as factPatch } from '@/app/api/facts/[id]/route';
import { GET as interviewGet } from '@/app/api/interview/route';
import { POST as answerPost } from '@/app/api/interview/answer/route';

const profile = { name: 'Ana', headline: 'Dev', contactLine: 'x@y.z' };
const master: Canned['master'] = {
  profile,
  facts: [
    { type: 'role', text: 'Dev at Orbit', section: 'Experiencia', period: { start: '2026-07', end: null }, tags: [] },
    { type: 'skill', text: 'Next.js [VERIFICAR]', section: 'Skills', tags: [] },
  ],
};

let deps: Deps;
let dir: string;
const setup = (canned: Canned = { master }) => {
  dir = mkdtempSync(join(tmpdir(), 'cv-exports-'));
  deps = { store: openStore(':memory:'), llm: new FakeLlm(canned), exportsDir: dir };
  setDepsForTests(deps);
};
beforeEach(() => setup());
afterEach(() => { setDepsForTests(undefined); rmSync(dir, { recursive: true, force: true }); });

const json = (method: string, body: unknown, url = 'http://t/api/x') =>
  new Request(url, { method, headers: { 'content-type': 'application/json' }, body: JSON.stringify(body) });
const get = (url = 'http://t/api/x') => new Request(url);
const ctx = (id: string) => ({ params: Promise.resolve({ id }) });

describe('import and facts', () => {
  it('imports markdown then lists facts', async () => {
    const r = await importPost(json('POST', { markdown: '# md' }));
    expect(r.status).toBe(200);
    expect(await r.json()).toEqual({ added: 2, kept: 0 });
    const facts = await (await factsGet(get())).json();
    expect(facts).toHaveLength(2);
  });
  it('rejects import without markdown', async () => {
    expect((await importPost(json('POST', {}))).status).toBe(400);
  });
  it('PATCH changes status and text', async () => {
    await importPost(json('POST', { markdown: '# md' }));
    const id = factId('skill', 'Next.js [VERIFICAR]');
    const r = await factPatch(json('PATCH', { status: 'confirmed', text: 'Next.js' }), ctx(id));
    expect(r.status).toBe(200);
    expect(deps.store.facts.get(id)).toMatchObject({ status: 'confirmed', text: 'Next.js' });
  });
  it('PATCH rejects bad status and unknown id', async () => {
    await importPost(json('POST', { markdown: '# md' }));
    const id = factId('skill', 'Next.js [VERIFICAR]');
    expect((await factPatch(json('PATCH', { status: 'nope' }), ctx(id))).status).toBe(400);
    expect((await factPatch(json('PATCH', { status: 'gap' }), ctx('missing'))).status).toBe(404);
  });
  it('missing API key: facts still 200, import is a readable 503', async () => {
    deps.llm = createAnthropicLlm({ apiKey: '' });
    delete process.env.ANTHROPIC_API_KEY;
    expect((await factsGet(get())).status).toBe(200);
    const r = await importPost(json('POST', { markdown: '# md' }));
    expect(r.status).toBe(503);
    expect(await r.json()).toEqual({ error: 'LLM_NOT_CONFIGURED' });
  });
});

describe('interview', () => {
  it('lists questions and a confirm answer changes the fact status', async () => {
    await importPost(json('POST', { markdown: '# md' }));
    const id = factId('skill', 'Next.js [VERIFICAR]');
    const qs = await (await interviewGet(get())).json();
    const q = qs.find((x: { factId: string; kind: string }) => x.factId === id && x.kind === 'confirm');
    expect(q).toBeTruthy();
    const r = await answerPost(json('POST', { questionId: q.id, action: 'confirm' }));
    expect(r.status).toBe(200);
    expect(deps.store.facts.get(id)!.status).toBe('confirmed');
    expect((await r.json()).some((x: { id: string }) => x.id === q.id)).toBe(false);
  });
  it('rejects bad actions and unknown questions', async () => {
    expect((await answerPost(json('POST', { questionId: 'x', action: 'dance' }))).status).toBe(400);
    expect((await answerPost(json('POST', { questionId: 'nope', action: 'confirm' }))).status).toBe(404);
  });
});
