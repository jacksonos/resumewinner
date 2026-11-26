import { describe, it, expect, vi, afterEach } from 'vitest';
import { createAnthropicLlm } from '@/adapters/anthropicLlm';
import type { Fact, Requirement } from '@/domain/types';

type Params = { model: string; temperature: number; system: string; tool_choice: { name: string }; messages: { content: string }[] };

/** Fake client that records the request and answers with one forced tool_use block. */
function fake(input: unknown) {
  // eslint-disable-next-line @typescript-eslint/no-unused-vars -- param only types create.mock.calls
  const create = vi.fn(async (_p: Params) => ({ content: [{ type: 'tool_use', name: 'result', input }] }));
  return { client: { messages: { create } }, req: () => create.mock.calls[0][0] };
}

const req: Requirement = { id: 'r1', text: 'TypeScript', kind: 'must', keywords: ['ts'] };
const fact: Fact = { id: 'f1', type: 'skill', text: 'TypeScript', source: 's', status: 'confirmed', tags: [] };

afterEach(() => vi.unstubAllEnvs());

describe('createAnthropicLlm', () => {
  it('without a key every method rejects LLM_NOT_CONFIGURED, construction does not throw', async () => {
    vi.stubEnv('ANTHROPIC_API_KEY', '');
    const llm = createAnthropicLlm({});
    await expect(llm.extractOffer('x')).rejects.toThrow('LLM_NOT_CONFIGURED');
    await expect(llm.extractMaster('x')).rejects.toThrow('LLM_NOT_CONFIGURED');
    await expect(llm.mapRequirements([], [])).rejects.toThrow('LLM_NOT_CONFIGURED');
    await expect(llm.writeBullets({ requirements: [], facts: [], language: 'es' })).rejects.toThrow('LLM_NOT_CONFIGURED');
    await expect(llm.entails({ section: 'summary', text: 't', factIds: [] }, [])).rejects.toThrow('LLM_NOT_CONFIGURED');
  });

  it('extractOffer parses valid output, uses haiku and temperature 0', async () => {
    const out = { title: 'Dev', company: 'Acme', language: 'es', requirements: [{ text: 'TS', kind: 'must', keywords: ['ts'] }] };
    const f = fake(out);
    expect(await createAnthropicLlm({ client: f.client }).extractOffer('raw')).toEqual(out);
    expect(f.req().model).toBe('claude-haiku-5-5');
    expect(f.req().temperature).toBe(0);
    expect(f.req().tool_choice.name).toBe('result');
  });

  it('extractOffer rejects invalid output with LLM_BAD_OUTPUT', async () => {
    const f = fake({ title: 'Dev' });
    await expect(createAnthropicLlm({ client: f.client }).extractOffer('raw')).rejects.toThrow('LLM_BAD_OUTPUT: extractOffer');
  });

  it('extractMaster keeps section on each fact, uses haiku', async () => {
    const out = {
      profile: { name: 'A', headline: 'H', contactLine: 'C' },
      facts: [{ type: 'skill', text: 'TS', section: 'Skills', tags: [] }],
    };
    const f = fake(out);
    const r = await createAnthropicLlm({ client: f.client }).extractMaster('# md');
    expect(r.facts[0].section).toBe('Skills');
    expect(f.req().model).toBe('claude-haiku-5-5');
    expect(f.req().temperature).toBe(0);
  });

  it('extractMaster rejects a fact without section', async () => {
    const f = fake({ profile: { name: 'A', headline: 'H', contactLine: 'C' }, facts: [{ type: 'skill', text: 'TS', tags: [] }] });
    await expect(createAnthropicLlm({ client: f.client }).extractMaster('# md')).rejects.toThrow('LLM_BAD_OUTPUT: extractMaster');
  });

  it('mapRequirements: valid -> mappings, sonnet, temperature 0, grounded prompt', async () => {
    const out = { mappings: [{ requirementId: 'r1', coverage: 'covered', factIds: ['f1'] }] };
    const f = fake(out);
    expect(await createAnthropicLlm({ client: f.client }).mapRequirements([req], [fact])).toEqual(out.mappings);
    expect(f.req().model).toBe('claude-sonnet-5-5');
    expect(f.req().temperature).toBe(0);
    expect(f.req().system).toMatch(/use only the provided facts; never add numbers, technologies, years or claims/i);
  });

  it('mapRequirements: invalid coverage -> LLM_BAD_OUTPUT', async () => {
    const f = fake({ mappings: [{ requirementId: 'r1', coverage: 'great', factIds: [] }] });
    await expect(createAnthropicLlm({ client: f.client }).mapRequirements([req], [fact])).rejects.toThrow('LLM_BAD_OUTPUT: mapRequirements');
  });

  it('writeBullets: valid -> bullets, language and facts in the request', async () => {
    const out = { bullets: [{ section: 'experience', parentId: 'f0', text: 'Used TypeScript', factIds: ['f1'] }] };
    const f = fake(out);
    const r = await createAnthropicLlm({ client: f.client }).writeBullets({ requirements: [req], facts: [fact], language: 'en' });
    expect(r).toEqual(out.bullets);
    expect(f.req().model).toBe('claude-sonnet-5-5');
    expect(f.req().temperature).toBe(0);
    expect(f.req().system).toMatch(/use only the provided facts; never add numbers, technologies, years or claims/i);
    expect(f.req().system).toMatch(/factIds/);
    expect(f.req().messages[0].content).toContain('"language":"en"');
  });

  it('writeBullets: bullet without factIds -> LLM_BAD_OUTPUT', async () => {
    const f = fake({ bullets: [{ section: 'summary', text: 'x' }] });
    await expect(
      createAnthropicLlm({ client: f.client }).writeBullets({ requirements: [], facts: [], language: 'es' }),
    ).rejects.toThrow('LLM_BAD_OUTPUT: writeBullets');
  });

  it('entails: valid -> verdict, sonnet, temperature 0, grounded prompt', async () => {
    const f = fake({ ok: false, unsupported: ['5 years'] });
    const r = await createAnthropicLlm({ client: f.client }).entails({ section: 'summary', text: '5 years TS', factIds: ['f1'] }, [fact]);
    expect(r).toEqual({ ok: false, unsupported: ['5 years'] });
    expect(f.req().model).toBe('claude-sonnet-5-5');
    expect(f.req().temperature).toBe(0);
    expect(f.req().system).toMatch(/use only the provided facts/i);
  });

  it('entails: invalid -> LLM_BAD_OUTPUT; no tool_use block -> LLM_BAD_OUTPUT', async () => {
    const f = fake({ ok: 'yes' });
    await expect(createAnthropicLlm({ client: f.client }).entails({ section: 'summary', text: 't', factIds: [] }, [])).rejects.toThrow('LLM_BAD_OUTPUT: entails');
    const empty = { messages: { create: async () => ({ content: [{ type: 'text' }] }) } };
    await expect(createAnthropicLlm({ client: empty }).entails({ section: 'summary', text: 't', factIds: [] }, [])).rejects.toThrow('LLM_BAD_OUTPUT: entails');
  });
});

describe('mapRequirements payload', () => {
  it('sends facts without status', async () => {
    const f = fake({ mappings: [] });
    await createAnthropicLlm({ client: f.client }).mapRequirements([req], [fact]);
    const user = f.req().messages[0].content;
    expect(user).not.toContain('status');
    expect(JSON.parse(user).facts).toEqual([{ id: 'f1', type: 'skill', text: 'TypeScript' }]);
  });
});
