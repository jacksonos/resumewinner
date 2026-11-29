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
import { POST as offersPost } from '@/app/api/offers/route';
import { GET as offerGet } from '@/app/api/offers/[id]/route';
import { POST as tailorPost } from '@/app/api/offers/[id]/tailor/route';
import { GET as jobGet } from '@/app/api/tailor-jobs/[jobId]/route';
import { GET as versionsGet } from '@/app/api/versions/route';
import { GET as exportGet } from '@/app/api/versions/[id]/export/route';
import { DELETE as dataDelete } from '@/app/api/data/route';
import { existsSync } from 'node:fs';

const profile = { name: 'Ana', headline: 'Dev', contactLine: 'x@y.z' };
const master: Canned['master'] = {
  profile,
  facts: [
    { type: 'role', text: 'Dev at Acme', section: 'Experiencia', period: { start: '2026-07', end: null }, tags: [] },
    { type: 'skill', text: 'Next.js [VERIFICAR]', section: 'Skills', tags: [] },
  ],
};

const MD = '## Experiencia\n### Dev at Acme\n## Skills\n- Next.js [VERIFICAR]';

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

/** Starts tailoring (202 + jobId) and polls the job route until it leaves 'running'. */
const tailorJob = async (offerId: string) => {
  const t = await tailorPost(json('POST', {}), ctx(offerId));
  expect(t.status).toBe(202);
  const { jobId } = await t.json();
  for (let i = 0; i < 400; i++) {
    const r = await jobGet(get(), { params: Promise.resolve({ jobId }) });
    expect(r.status).toBe(200);
    const job = await r.json();
    if (job.status !== 'running') return job;
    await new Promise((res) => setTimeout(res, 5));
  }
  throw new Error('job did not finish');
};

describe('import and facts', () => {
  it('imports markdown then lists facts', async () => {
    const r = await importPost(json('POST', { markdown: MD }));
    expect(r.status).toBe(200);
    expect(await r.json()).toMatchObject({ added: 2, kept: 0, summary: { total: 2 } });
    const facts = await (await factsGet(get())).json();
    expect(facts).toHaveLength(2);
  });
  it('rejects import without markdown', async () => {
    expect((await importPost(json('POST', {}))).status).toBe(400);
  });
  it('PATCH changes status and text', async () => {
    await importPost(json('POST', { markdown: MD }));
    const id = factId('skill', 'Next.js');
    const r = await factPatch(json('PATCH', { status: 'confirmed', text: 'Next.js' }), ctx(id));
    expect(r.status).toBe(200);
    expect(deps.store.facts.get(id)).toMatchObject({ status: 'confirmed', text: 'Next.js' });
  });
  it('PATCH can move a rejected fact back to unverified (and edit it) without confirming', async () => {
    await importPost(json('POST', { markdown: MD }));
    const id = factId('skill', 'Next.js');
    await factPatch(json('PATCH', { status: 'gap' }), ctx(id));
    expect((await factPatch(json('PATCH', { status: 'unverified' }), ctx(id))).status).toBe(200);
    expect(deps.store.facts.get(id)!.status).toBe('unverified');
    await factPatch(json('PATCH', { status: 'gap' }), ctx(id));
    await factPatch(json('PATCH', { text: 'Next.js 16', status: 'unverified' }), ctx(id));
    expect(deps.store.facts.get(id)).toMatchObject({ text: 'Next.js 16', status: 'unverified' });
  });
  it('PATCH rejects bad status and unknown id', async () => {
    await importPost(json('POST', { markdown: MD }));
    const id = factId('skill', 'Next.js');
    expect((await factPatch(json('PATCH', { status: 'nope' }), ctx(id))).status).toBe(400);
    expect((await factPatch(json('PATCH', { status: 'gap' }), ctx('missing'))).status).toBe(404);
  });
  it('missing API key: facts still 200, import is a readable 503', async () => {
    deps.llm = createAnthropicLlm({ apiKey: '' });
    delete process.env.ANTHROPIC_API_KEY;
    expect((await factsGet(get())).status).toBe(200);
    const r = await importPost(json('POST', { markdown: MD }));
    expect(r.status).toBe(503);
    expect(await r.json()).toEqual({ error: 'LLM_NOT_CONFIGURED' });
  });
});

describe('interview', () => {
  it('lists questions and a confirm answer changes the fact status', async () => {
    await importPost(json('POST', { markdown: MD }));
    const id = factId('skill', 'Next.js');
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

const offer = {
  title: 'Dev', company: 'Acme', language: 'es',
  requirements: [{ text: 'Next.js', kind: 'must' as const, keywords: ['next.js'] }],
};

describe('offers', () => {
  it('blank offer -> 400 EMPTY_OFFER and nothing stored', async () => {
    const r = await offersPost(json('POST', { raw: '   ' }));
    expect(r.status).toBe(400);
    expect(await r.json()).toEqual({ error: 'EMPTY_OFFER' });
    expect(deps.store.offers.list()).toEqual([]);
  });
  it('zero requirements -> 400 NO_REQUIREMENTS and nothing persisted', async () => {
    setup({ master, offer: { ...offer, requirements: [] } });
    const r = await offersPost(json('POST', { raw: 'some offer' }));
    expect(r.status).toBe(400);
    expect(await r.json()).toEqual({ error: 'NO_REQUIREMENTS' });
    expect(deps.store.offers.list()).toEqual([]);
  });
  it('missing key -> 503 LLM_NOT_CONFIGURED, facts still 200', async () => {
    delete process.env.ANTHROPIC_API_KEY;
    deps.llm = createAnthropicLlm({});
    const r = await offersPost(json('POST', { raw: 'some offer' }));
    expect(r.status).toBe(503);
    expect(await r.json()).toEqual({ error: 'LLM_NOT_CONFIGURED' });
    expect((await factsGet(get())).status).toBe(200);
  });
  it('analyzes, fetches and tailors an offer; unknown offer -> 404', async () => {
    setup({ master, offer, mappings: [{ requirementId: 'r1', coverage: 'covered', factIds: [factId('role', 'Dev at Acme')] }] });
    await importPost(json('POST', { markdown: MD }));
    const { offerId, fit } = await (await offersPost(json('POST', { raw: 'some offer' }))).json();
    expect(fit.score).toBe(100);
    const saved = await (await offerGet(get(), ctx(offerId))).json();
    expect(saved.offer.company).toBe('Acme');
    const job = await tailorJob(offerId);
    expect(job).toMatchObject({ status: 'done', phase: 'assembling' });
    expect(deps.store.versions.get(job.versionId)!.offerId).toBe(offerId);
    expect((await offerGet(get(), ctx('nope'))).status).toBe(404);
    expect((await tailorPost(json('POST', {}), ctx('nope'))).status).toBe(404);
  });
  it('tailor job stores the error code when the LLM is not configured', async () => {
    setup({ master, offer, mappings: [{ requirementId: 'r1', coverage: 'covered', factIds: [factId('role', 'Dev at Acme')] }] });
    await importPost(json('POST', { markdown: MD }));
    const { offerId } = await (await offersPost(json('POST', { raw: 'some offer' }))).json();
    delete process.env.ANTHROPIC_API_KEY;
    deps.llm = createAnthropicLlm({});
    expect(await tailorJob(offerId)).toMatchObject({ status: 'error', error: 'LLM_NOT_CONFIGURED' });
  });
  it('unknown tailor job -> 404 TAILOR_JOB_NOT_FOUND', async () => {
    const r = await jobGet(get(), { params: Promise.resolve({ jobId: 'nope' }) });
    expect(r.status).toBe(404);
    expect(await r.json()).toEqual({ error: 'TAILOR_JOB_NOT_FOUND' });
  });
});

describe('versions, export and wipe', () => {
  const full = async () => {
    setup({ master, offer, mappings: [{ requirementId: 'r1', coverage: 'covered', factIds: [factId('role', 'Dev at Acme')] }] });
    await importPost(json('POST', { markdown: MD }));
    const { offerId } = await (await offersPost(json('POST', { raw: 'some offer' }))).json();
    return (await tailorJob(offerId)).versionId as string;
  };
  it('lists versions and exports markdown with headers', async () => {
    const id = await full();
    const list = await (await versionsGet(get())).json();
    expect(list).toMatchObject([{ id, title: 'Dev', company: 'Acme' }]);
    const r = await exportGet(get(`http://t/x?format=md`), ctx(id));
    expect(r.status).toBe(200);
    expect(r.headers.get('content-type')).toContain('text/markdown');
    expect(r.headers.get('content-disposition')).toContain('CV.md');
    expect(await r.text()).toContain('Ana');
  });
  it('exports docx and rejects unknown format', async () => {
    const id = await full();
    const r = await exportGet(get('http://t/x?format=docx'), ctx(id));
    expect(r.headers.get('content-type')).toContain('wordprocessingml');
    expect((await r.arrayBuffer()).byteLength).toBeGreaterThan(1000);
    expect((await exportGet(get('http://t/x?format=exe'), ctx(id))).status).toBe(400);
  });
  it('unknown version -> 404', async () => {
    expect((await exportGet(get('http://t/x?format=md'), ctx('nope'))).status).toBe(404);
  });
  it('DELETE /api/data empties facts, offers, versions and exports', async () => {
    const id = await full();
    await exportGet(get('http://t/x?format=md'), ctx(id));
    expect(existsSync(dir)).toBe(true);
    expect((await dataDelete()).status).toBe(200);
    expect(deps.store.facts.all()).toEqual([]);
    expect(deps.store.offers.list()).toEqual([]);
    expect(deps.store.versions.list()).toEqual([]);
    expect(existsSync(dir)).toBe(false);
  });
});
