import { describe, it, expect, vi, afterEach } from 'vitest';
import { createAnthropicLlm } from '@/adapters/anthropicLlm';


type Params = { model: string; temperature: number; system: string; tool_choice: { name: string }; messages: { content: string }[] };

/** Fake client that records the request and answers with one forced tool_use block. */
function fake(input: unknown) {
  const create = vi.fn(async (_p: Params) => ({ content: [{ type: 'tool_use', name: 'result', input }] }));
  return { client: { messages: { create } }, req: () => create.mock.calls[0][0] };
}


afterEach(() => vi.unstubAllEnvs());

describe('createAnthropicLlm', () => {
  it('without a key every method rejects LLM_NOT_CONFIGURED, construction does not throw', async () => {
    vi.stubEnv('ANTHROPIC_API_KEY', '');
    const llm = createAnthropicLlm({});
    await expect(llm.extractOffer('x')).rejects.toThrow('LLM_NOT_CONFIGURED');
    await expect(llm.extractMaster('x')).rejects.toThrow('LLM_NOT_CONFIGURED');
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
});
