import { describe, it, expect, vi } from 'vitest';
import { configuredProviders, createLlmFromEnv, extractionSalt, resolveLlmConfig, resolveMaxRetries, resolveTemperature, selectProvider } from '@/adapters/llm/providers';
import { PROMPT_VERSION } from '@/adapters/llm/prompts';
import { createAnthropicLlm } from '@/adapters/anthropicLlm';

const offer = { title: 'Dev', company: 'Acme', language: 'es', requirements: [{ text: 'TS', kind: 'must', keywords: ['ts'] }] };
const toolReply = () =>
  new Response(JSON.stringify({ choices: [{ message: { content: JSON.stringify(offer), tool_calls: [{ function: { name: 'result', arguments: JSON.stringify(offer) } }] } }] }), { status: 200 });

function fake() {
  const f = vi.fn(async () => toolReply());
  const sent = () => {
    const [url, init] = f.mock.calls[0] as unknown as [string, RequestInit];
    return { url, headers: init.headers as Record<string, string>, body: JSON.parse(init.body as string) };
  };
  return { fetch: f as unknown as typeof fetch, sent };
}
const run = async (env: Record<string, string>) => {
  const f = fake();
  const out = await createLlmFromEnv(env, { fetch: f.fetch, sleep: async () => {} }).extractOffer('raw');
  return { out, ...f.sent() };
};

describe('selectProvider', () => {
  it('defaults to anthropic (which then says LLM_NOT_CONFIGURED)', () => expect(selectProvider({})).toBe('anthropic'));
  it('one key picks that provider', () => {
    expect(selectProvider({ OPENROUTER_API_KEY: 'k' })).toBe('openrouter');
    expect(selectProvider({ GROQ_API_KEY: 'k' })).toBe('groq');
    expect(selectProvider({ OPENAI_API_KEY: 'k' })).toBe('openai');
    expect(selectProvider({ LLM_BASE_URL: 'http://x/v1' })).toBe('custom');
    expect(selectProvider({ ANTHROPIC_API_KEY: 'k' })).toBe('anthropic');
  });
  it('keeps the historical OpenRouter + Anthropic combination on openrouter', () =>
    expect(selectProvider({ OPENROUTER_API_KEY: 'k', ANTHROPIC_API_KEY: 'a' })).toBe('openrouter'));
  it('several other keys without LLM_PROVIDER is ambiguous, not a silent pick', () => {
    expect(() => selectProvider({ GROQ_API_KEY: 'k', OPENAI_API_KEY: 'o' })).toThrow('LLM_PROVIDER_AMBIGUOUS');
    expect(() => selectProvider({ OPENROUTER_API_KEY: 'k', GROQ_API_KEY: 'g' })).toThrow('LLM_PROVIDER_AMBIGUOUS');
    expect(configuredProviders({ GROQ_API_KEY: 'k', OPENAI_API_KEY: 'o', GROQ_MODEL_EXTRACT: 'm' })).toEqual(['groq', 'openai']);
  });
  it('LLM_PROVIDER wins, an unknown value is ignored', () => {
    expect(selectProvider({ GROQ_API_KEY: 'k', OPENAI_API_KEY: 'o', LLM_PROVIDER: 'openai' })).toBe('openai');
    expect(selectProvider({ OPENROUTER_API_KEY: 'k', LLM_PROVIDER: 'anthropic' })).toBe('anthropic');
    expect(selectProvider({ LLM_PROVIDER: 'nope', OPENROUTER_API_KEY: 'k' })).toBe('openrouter');
  });
});

describe('resolveTemperature', () => {
  it('defaults to 0 and accepts 0 to 2', () => {
    expect(resolveTemperature({})).toBe(0);
    expect(resolveTemperature({ LLM_TEMPERATURE: '' })).toBe(0);
    expect(resolveTemperature({ LLM_TEMPERATURE: '0.7' })).toBe(0.7);
    expect(resolveTemperature({ LLM_TEMPERATURE: '2' })).toBe(2);
  });
  it('rejects anything else', () => {
    for (const t of ['abc', '-1', '2.1', 'NaN']) expect(() => resolveTemperature({ LLM_TEMPERATURE: t }), t).toThrow('LLM_TEMPERATURE_INVALID');
  });
});

describe('LLM_MAX_RETRIES', () => {
  it('defaults to 3 and accepts whole numbers 0 to 10', () => {
    expect(resolveMaxRetries({})).toBe(3);
    expect(resolveMaxRetries({ LLM_MAX_RETRIES: '' })).toBe(3);
    expect(resolveMaxRetries({ LLM_MAX_RETRIES: '0' })).toBe(0);
    expect(resolveMaxRetries({ LLM_MAX_RETRIES: '10' })).toBe(10);
  });
  it('rejects anything else with LLM_RETRIES_INVALID, lazily', async () => {
    for (const v of ['-1', '11', '2.5', 'many']) expect(() => resolveMaxRetries({ LLM_MAX_RETRIES: v }), v).toThrow('LLM_RETRIES_INVALID');
    const llm = createLlmFromEnv({ OPENROUTER_API_KEY: 'k', LLM_MAX_RETRIES: 'many' });
    await expect(llm.extractOffer('x')).rejects.toThrow('LLM_RETRIES_INVALID');
  });
  it('reaches the adapter: 0 means one call, 2 means three', async () => {
    const calls = async (retries: string) => {
      const f = vi.fn(async () => new Response('no', { status: 429 }));
      const llm = createLlmFromEnv({ OPENROUTER_API_KEY: 'k', LLM_MAX_RETRIES: retries }, { fetch: f as unknown as typeof fetch, sleep: async () => {} });
      await expect(llm.extractOffer('x')).rejects.toThrow('LLM_UPSTREAM_ERROR: 429');
      return f.mock.calls.length;
    };
    expect(await calls('0')).toBe(1);
    expect(await calls('2')).toBe(3);
  });
});

describe('requests per preset (fake fetch)', () => {
  const forced = { type: 'function', function: { name: 'result' } };

  it('openrouter: exact URL, bearer, defaults, temperature 0, forced tool, no response_format', async () => {
    const r = await run({ OPENROUTER_API_KEY: 'sk-or' });
    expect(r.out).toEqual(offer);
    expect(r.url).toBe('https://openrouter.ai/api/v1/chat/completions');
    expect(r.headers.Authorization).toBe('Bearer sk-or');
    expect(r.body.model).toBe('anthropic/claude-haiku-4.5');
    expect(r.body.temperature).toBe(0);
    expect(r.body.tool_choice).toEqual(forced);
    expect(r.body.response_format).toBeUndefined();
    expect(r.body.reasoning).toEqual({ exclude: true });
  });
  it('openrouter: OPENROUTER_BASE_URL and models from env', async () => {
    const r = await run({ OPENROUTER_API_KEY: 'k', OPENROUTER_BASE_URL: 'http://proxy.local/v1/', OPENROUTER_MODEL_EXTRACT: 'env/extract' });
    expect(r.url).toBe('http://proxy.local/v1/chat/completions');
    expect(r.body.model).toBe('env/extract');
  });
  it('groq: exact URL, bearer, model from env, temperature 0, forced tool, no response_format, no reasoning params', async () => {
    const r = await run({ GROQ_API_KEY: 'gsk', GROQ_MODEL_EXTRACT: 'g/extract', GROQ_MODEL_REASON: 'g/reason' });
    expect(r.url).toBe('https://api.groq.com/openai/v1/chat/completions');
    expect(r.headers.Authorization).toBe('Bearer gsk');
    expect(r.body.model).toBe('g/extract');
    expect(r.body.temperature).toBe(0);
    expect(r.body.tool_choice).toEqual(forced);
    expect(r.body.response_format).toBeUndefined();
    expect(r.body).not.toHaveProperty('reasoning');
    expect(r.body).not.toHaveProperty('reasoning_effort');
  });
  it('openai: exact URL and bearer', async () => {
    const r = await run({ OPENAI_API_KEY: 'sk-oa', OPENAI_MODEL_EXTRACT: 'o/e', OPENAI_MODEL_REASON: 'o/r' });
    expect(r.url).toBe('https://api.openai.com/v1/chat/completions');
    expect(r.headers.Authorization).toBe('Bearer sk-oa');
    expect(r.body.model).toBe('o/e');
  });
  it('custom: LLM_BASE_URL, with and without a key', async () => {
    const base = { LLM_PROVIDER: 'custom', LLM_BASE_URL: 'http://127.0.0.1:8787/v1', LLM_MODEL_EXTRACT: 'm1', LLM_MODEL_REASON: 'm2' };
    const a = await run({ ...base, LLM_API_KEY: 'k' });
    expect(a.url).toBe('http://127.0.0.1:8787/v1/chat/completions');
    expect(a.headers.Authorization).toBe('Bearer k');
    expect(a.body.model).toBe('m1');
    const b = await run(base);
    expect(b.headers).not.toHaveProperty('Authorization');
  });
  it('LLM_TEMPERATURE is sent', async () => expect((await run({ GROQ_API_KEY: 'k', GROQ_MODEL_EXTRACT: 'a', GROQ_MODEL_REASON: 'b', LLM_TEMPERATURE: '0.3' })).body.temperature).toBe(0.3));
  it('LLM_REASONING_EFFORT is sent only when set', async () => {
    const r = await run({ GROQ_API_KEY: 'k', GROQ_MODEL_EXTRACT: 'a', GROQ_MODEL_REASON: 'b', LLM_REASONING_EFFORT: 'low' });
    expect(r.body.reasoning_effort).toBe('low');
  });
});

describe('legacy aliases', () => {
  it('OPENROUTER_STRUCTURED and OPENROUTER_REASONING_EFFORT still work; LLM_* wins', async () => {
    const a = await run({ OPENROUTER_API_KEY: 'k', OPENROUTER_STRUCTURED: 'json_schema', OPENROUTER_REASONING_EFFORT: 'low' });
    expect(a.body.response_format.type).toBe('json_schema');
    expect(a.body.tools).toBeUndefined();
    expect(a.body.reasoning).toEqual({ exclude: true, effort: 'low' });
    const b = await run({ OPENROUTER_API_KEY: 'k', OPENROUTER_STRUCTURED: 'json_schema', LLM_STRUCTURED: 'tools', LLM_REASONING_EFFORT: 'high', OPENROUTER_REASONING_EFFORT: 'low' });
    expect(b.body.tools).toBeDefined();
    expect(b.body.reasoning).toEqual({ exclude: true, effort: 'high' });
  });
  it('an invalid effort is ignored', async () => {
    expect((await run({ OPENROUTER_API_KEY: 'k', LLM_REASONING_EFFORT: 'extreme' })).body.reasoning).toEqual({ exclude: true });
  });
});

describe('configuration errors are lazy and carry the LLM_* code', () => {
  const llm = (env: Record<string, string>) => createLlmFromEnv(env);
  it('groq and openai with a key but no model: LLM_MODEL_MISSING naming the variable', async () => {
    await expect(llm({ GROQ_API_KEY: 'k' }).extractOffer('x')).rejects.toThrow(/^LLM_MODEL_MISSING: .*GROQ_MODEL_EXTRACT and GROQ_MODEL_REASON/);
    await expect(llm({ OPENAI_API_KEY: 'k', OPENAI_MODEL_EXTRACT: 'x' }).extractOffer('x')).rejects.toThrow(/OPENAI_MODEL_REASON/);
  });
  it('no key at all is still LLM_NOT_CONFIGURED', async () => {
    await expect(llm({ LLM_PROVIDER: 'groq' }).extractOffer('x')).rejects.toThrow('LLM_NOT_CONFIGURED');
    await expect(llm({}).extractOffer('x')).rejects.toThrow('LLM_NOT_CONFIGURED');
  });
  it('invalid temperature and ambiguous providers reject every method, construction never throws', async () => {
    const t = llm({ OPENROUTER_API_KEY: 'k', LLM_TEMPERATURE: 'hot' });
    await expect(t.extractMaster('x')).rejects.toThrow('LLM_TEMPERATURE_INVALID');
    await expect(t.entails({ section: 'summary', text: 't', factIds: [] }, [])).rejects.toThrow('LLM_TEMPERATURE_INVALID');
    await expect(llm({ GROQ_API_KEY: 'k', OPENAI_API_KEY: 'o' }).extractOffer('x')).rejects.toThrow('LLM_PROVIDER_AMBIGUOUS');
  });
});

describe('Anthropic and the cache salt', () => {
  it('Anthropic sends the configured temperature', async () => {
    const create = vi.fn(async () => ({ content: [{ type: 'tool_use', name: 'result', input: offer }] }));
    await createAnthropicLlm({ client: { messages: { create } }, temperature: 0.4 }).extractOffer('x');
    expect((create.mock.calls[0] as unknown as [{ temperature: number }])[0].temperature).toBe(0.4);
  });
  it('LLM_TEMPERATURE above 1 is capped for Anthropic', () => {
    const c = resolveLlmConfig({ ANTHROPIC_API_KEY: 'k', LLM_TEMPERATURE: '1.5' });
    expect(c.provider === 'anthropic' && c.temperature).toBe(1);
  });
  it('the salt names provider, extraction model and prompt version', () => {
    expect(extractionSalt(resolveLlmConfig({ GROQ_API_KEY: 'k', GROQ_MODEL_EXTRACT: 'g/e', GROQ_MODEL_REASON: 'g/r' }))).toBe(`groq|g/e|${PROMPT_VERSION}`);
    expect(extractionSalt(resolveLlmConfig({ OPENROUTER_API_KEY: 'k' }))).toBe(`openrouter|anthropic/claude-haiku-4.5|${PROMPT_VERSION}`);
  });
});
