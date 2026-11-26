import { describe, it, expect, vi, afterEach } from 'vitest';
import { createOpenRouterLlm } from '@/adapters/openRouterLlm';
import type { Fact, Requirement } from '@/domain/types';

const KEY = 'sk-or-test-secret';
const req: Requirement = { id: 'r1', text: 'TypeScript', kind: 'must', keywords: ['ts'] };
const fact: Fact = { id: 'f1', type: 'skill', text: 'TypeScript', source: 's', status: 'confirmed', tags: [] };
const offer = { title: 'Dev', company: 'Acme', language: 'es', requirements: [{ text: 'TS', kind: 'must', keywords: ['ts'] }] };

const reply = (content: string) =>
  new Response(JSON.stringify({ choices: [{ message: { content } }] }), { status: 200 });

function fake(res: () => Response) {
  const f = vi.fn(async (...args: [string, RequestInit]) => (args.length ? res() : res()));
  const sent = () => {
    const [url, init] = f.mock.calls[0];
    return { url, headers: init.headers as Record<string, string>, body: JSON.parse(init.body as string) };
  };
  return { fetch: f as unknown as typeof fetch, sent };
}

afterEach(() => vi.unstubAllEnvs());

describe('createOpenRouterLlm', () => {
  it('without a key every method rejects LLM_NOT_CONFIGURED; construction does not throw', async () => {
    vi.stubEnv('OPENROUTER_API_KEY', '');
    const f = fake(() => reply('{}'));
    const llm = createOpenRouterLlm({ fetch: f.fetch });
    await expect(llm.extractOffer('x')).rejects.toThrow('LLM_NOT_CONFIGURED');
    await expect(llm.extractMaster('x')).rejects.toThrow('LLM_NOT_CONFIGURED');
    await expect(llm.mapRequirements([], [])).rejects.toThrow('LLM_NOT_CONFIGURED');
    await expect(llm.writeBullets({ requirements: [], facts: [], language: 'es' })).rejects.toThrow('LLM_NOT_CONFIGURED');
    await expect(llm.entails({ section: 'summary', text: 't', factIds: [] }, [])).rejects.toThrow('LLM_NOT_CONFIGURED');
    expect(f.fetch).not.toHaveBeenCalled();
  });

  it('sends url, bearer auth, model, temperature 0, json_schema and no identifying headers', async () => {
    const f = fake(() => reply(JSON.stringify(offer)));
    const llm = createOpenRouterLlm({ apiKey: KEY, fetch: f.fetch, structured: 'json_schema', models: { extract: 'x/extract', reason: 'x/reason' } });
    expect(await llm.extractOffer('raw')).toEqual(offer);
    const { url, headers, body } = f.sent();
    expect(url).toBe('https://openrouter.ai/api/v1/chat/completions');
    expect(headers.Authorization).toBe(`Bearer ${KEY}`);
    expect(Object.keys(headers).map((k) => k.toLowerCase())).not.toContain('http-referer');
    expect(Object.keys(headers).map((k) => k.toLowerCase())).not.toContain('x-title');
    expect(body.model).toBe('x/extract');
    expect(body.temperature).toBe(0);
    expect(body.max_tokens).toBe(16384);
    expect(body.tools).toBeUndefined();
    expect(body.response_format.type).toBe('json_schema');
    expect(body.response_format.json_schema.strict).toBe(true);
    expect(body.response_format.json_schema.schema.type).toBe('object');
    expect(body.messages[1].content).toBe('raw');
  });

  describe('base URL', () => {
    const urlFor = async (opts: { baseUrl?: string }) => {
      const f = fake(() => reply(JSON.stringify(offer)));
      await createOpenRouterLlm({ apiKey: KEY, fetch: f.fetch, ...opts }).extractOffer('raw');
      return f.sent().url;
    };
    it('defaults to openrouter.ai when nothing is set', async () => {
      vi.stubEnv('OPENROUTER_BASE_URL', '');
      expect(await urlFor({})).toBe('https://openrouter.ai/api/v1/chat/completions');
    });
    it('uses opts.baseUrl', async () => {
      expect(await urlFor({ baseUrl: 'http://127.0.0.1:8787/v1' })).toBe('http://127.0.0.1:8787/v1/chat/completions');
    });
    it('uses OPENROUTER_BASE_URL, and opts wins over env', async () => {
      vi.stubEnv('OPENROUTER_BASE_URL', 'http://proxy.local/v1');
      expect(await urlFor({})).toBe('http://proxy.local/v1/chat/completions');
      expect(await urlFor({ baseUrl: 'http://other/v1' })).toBe('http://other/v1/chat/completions');
    });
    it('strips trailing slashes', async () => {
      expect(await urlFor({ baseUrl: 'http://x/v1//' })).toBe('http://x/v1/chat/completions');
    });
  });

  it('uses the reason model for mapRequirements, writeBullets and entails', async () => {
    const outs = [
      { mappings: [{ requirementId: 'r1', coverage: 'covered', factIds: ['f1'] }] },
      { bullets: [{ section: 'summary', text: 'x', factIds: ['f1'] }] },
      { ok: true, unsupported: [] },
    ];
    let i = 0;
    const f = fake(() => reply(JSON.stringify(outs[i++])));
    const llm = createOpenRouterLlm({ apiKey: KEY, fetch: f.fetch, models: { extract: 'x/extract', reason: 'x/reason' } });
    expect(await llm.mapRequirements([req], [fact])).toEqual(outs[0]!.mappings);
    expect(await llm.writeBullets({ requirements: [req], facts: [fact], language: 'en' })).toEqual((outs[1] as { bullets: unknown }).bullets);
    expect(await llm.entails({ section: 'summary', text: 'x', factIds: ['f1'] }, [fact])).toEqual(outs[2]);
    const models = (f.fetch as unknown as ReturnType<typeof vi.fn>).mock.calls.map((c) => JSON.parse(c[1].body).model);
    expect(models).toEqual(['x/reason', 'x/reason', 'x/reason']);
  });

  it('extractMaster uses the extract model and keeps section', async () => {
    const out = { profile: { name: 'A', headline: 'H', contactLine: 'C' }, facts: [{ type: 'skill', text: 'TS', section: 'Skills', tags: [] }] };
    const f = fake(() => reply(JSON.stringify(out)));
    const r = await createOpenRouterLlm({ apiKey: KEY, fetch: f.fetch, models: { extract: 'x/extract' } }).extractMaster('# md');
    expect(r.facts[0]!.section).toBe('Skills');
    expect(f.sent().body.model).toBe('x/extract');
  });

  describe('tools mode (default)', () => {
    const toolReply = (args: unknown, finish = 'tool_calls') =>
      new Response(JSON.stringify({ choices: [{ finish_reason: finish, message: { content: null, tool_calls: [{ function: { name: 'result', arguments: JSON.stringify(args) } }] } }] }), { status: 200 });

    it('sends tools, tool_choice, reasoning.exclude, seed, temperature 0, max_tokens; no response_format', async () => {
      const f = fake(() => toolReply(offer));
      expect(await createOpenRouterLlm({ apiKey: KEY, fetch: f.fetch }).extractOffer('raw')).toEqual(offer);
      const { body } = f.sent();
      expect(body.tools[0].type).toBe('function');
      expect(body.tools[0].function.name).toBe('result');
      expect(body.tools[0].function.parameters.type).toBe('object');
      expect(body.tool_choice).toEqual({ type: 'function', function: { name: 'result' } });
      expect(body.reasoning).toEqual({ exclude: true });
      expect(body.seed).toBe(42);
      expect(body.temperature).toBe(0);
      expect(body.max_tokens).toBe(16384);
      expect(body.response_format).toBeUndefined();
    });

    it('adds reasoning effort from env', async () => {
      vi.stubEnv('OPENROUTER_REASONING_EFFORT', 'low');
      const f = fake(() => toolReply(offer));
      await createOpenRouterLlm({ apiKey: KEY, fetch: f.fetch }).extractOffer('raw');
      expect(f.sent().body.reasoning).toEqual({ exclude: true, effort: 'low' });
    });

    it('ignores an invalid effort value', async () => {
      vi.stubEnv('OPENROUTER_REASONING_EFFORT', 'extreme');
      const f = fake(() => toolReply(offer));
      await createOpenRouterLlm({ apiKey: KEY, fetch: f.fetch }).extractOffer('raw');
      expect(f.sent().body.reasoning).toEqual({ exclude: true });
    });

    it('OPENROUTER_STRUCTURED=json_schema selects json_schema mode', async () => {
      vi.stubEnv('OPENROUTER_STRUCTURED', 'json_schema');
      const f = fake(() => reply(JSON.stringify(offer)));
      expect(await createOpenRouterLlm({ apiKey: KEY, fetch: f.fetch }).extractOffer('raw')).toEqual(offer);
      expect(f.sent().body.response_format.type).toBe('json_schema');
      expect(f.sent().body.tools).toBeUndefined();
    });

    it('falls back to JSON in message.content (fenced too) when there is no tool call', async () => {
      const f = fake(() => reply('```json\n' + JSON.stringify(offer) + '\n```'));
      expect(await createOpenRouterLlm({ apiKey: KEY, fetch: f.fetch }).extractOffer('raw')).toEqual(offer);
    });

    it('bad arguments shape or non-JSON arguments -> LLM_BAD_OUTPUT', async () => {
      const f = fake(() => toolReply({ title: 'Dev' }));
      await expect(createOpenRouterLlm({ apiKey: KEY, fetch: f.fetch }).extractOffer('r')).rejects.toThrow('LLM_BAD_OUTPUT: extractOffer');
      const g = fake(() => new Response(JSON.stringify({ choices: [{ message: { tool_calls: [{ function: { arguments: 'nope' } }] } }] }), { status: 200 }));
      await expect(createOpenRouterLlm({ apiKey: KEY, fetch: g.fetch }).extractOffer('r')).rejects.toThrow('LLM_BAD_OUTPUT: extractOffer');
    });

    it('finish_reason length with no usable output -> LLM_BAD_OUTPUT', async () => {
      const f = fake(() => new Response(JSON.stringify({ choices: [{ finish_reason: 'length', message: { content: '' } }] }), { status: 200 }));
      await expect(createOpenRouterLlm({ apiKey: KEY, fetch: f.fetch }).extractOffer('r')).rejects.toThrow('LLM_BAD_OUTPUT: extractOffer');
    });
  });

  describe('retry', () => {
    const ok = () => reply(JSON.stringify(offer));
    const status = (s: number, headers?: Record<string, string>) => () => new Response(`body-secret ${KEY}`, { status: s, headers });
    function seq(...steps: (() => Response | Error)[]) {
      let i = 0;
      const f = vi.fn(async () => {
        const r = steps[Math.min(i++, steps.length - 1)]!();
        if (r instanceof Error) throw r;
        return r;
      });
      return { fetch: f as unknown as typeof fetch, calls: f };
    }
    const mk = (fetch: typeof globalThis.fetch, sleep: (ms: number) => Promise<void>) => createOpenRouterLlm({ apiKey: KEY, fetch, sleep });

    it('429 then 200 succeeds after sleeping 1000ms', async () => {
      const s = seq(status(429), ok);
      const sleep = vi.fn(async () => {});
      expect(await mk(s.fetch, sleep).extractOffer('r')).toEqual(offer);
      expect(sleep.mock.calls).toEqual([[1000]]);
      expect(s.calls).toHaveBeenCalledTimes(2);
    });

    it('backs off 1s then 2s, and a 502/503 and network error are retried too', async () => {
      const s = seq(status(502), () => new Error('socket hang up'), ok);
      const sleep = vi.fn(async () => {});
      expect(await mk(s.fetch, sleep).extractOffer('r')).toEqual(offer);
      expect(sleep.mock.calls).toEqual([[1000], [2000]]);
      const t = seq(status(503), ok);
      expect(await mk(t.fetch, vi.fn(async () => {})).extractOffer('r')).toEqual(offer);
    });

    it('three 429 -> LLM_UPSTREAM_ERROR: 429 with no key or body', async () => {
      const s = seq(status(429));
      const err = (await mk(s.fetch, async () => {}).extractOffer('r').catch((e: Error) => e)) as Error;
      expect(err.message).toBe('LLM_UPSTREAM_ERROR: 429');
      expect(err.message).not.toContain(KEY);
      expect(err.message).not.toContain('body-secret');
      expect(s.calls).toHaveBeenCalledTimes(3);
    });

    it('persistent network errors -> LLM_UPSTREAM_ERROR: network after 3 attempts', async () => {
      const s = seq(() => new Error(`fail ${KEY}`));
      await expect(mk(s.fetch, async () => {}).extractOffer('r')).rejects.toThrow(/^LLM_UPSTREAM_ERROR: network$/);
      expect(s.calls).toHaveBeenCalledTimes(3);
    });

    it('honours a numeric Retry-After and caps it at 30s', async () => {
      const sleep = vi.fn(async () => {});
      await mk(seq(status(429, { 'Retry-After': '5' }), ok).fetch, sleep).extractOffer('r');
      await mk(seq(status(429, { 'Retry-After': '999' }), ok).fetch, sleep).extractOffer('r');
      expect(sleep.mock.calls).toEqual([[5000], [30000]]);
    });

    it('401 and 500 are not retried', async () => {
      for (const code of [401, 500]) {
        const s = seq(status(code));
        await expect(mk(s.fetch, async () => {}).extractOffer('r')).rejects.toThrow(`LLM_UPSTREAM_ERROR: ${code}`);
        expect(s.calls).toHaveBeenCalledTimes(1);
      }
    });
  });

  it('default models come from env, then built-in defaults', async () => {
    vi.stubEnv('OPENROUTER_MODEL_EXTRACT', 'env/extract');
    vi.stubEnv('OPENROUTER_MODEL_REASON', '');
    const f = fake(() => reply(JSON.stringify(offer)));
    await createOpenRouterLlm({ apiKey: KEY, fetch: f.fetch }).extractOffer('r');
    expect(f.sent().body.model).toBe('env/extract');
    const g = fake(() => reply(JSON.stringify({ ok: true, unsupported: [] })));
    await createOpenRouterLlm({ apiKey: KEY, fetch: g.fetch }).entails({ section: 'summary', text: 't', factIds: [] }, []);
    expect(g.sent().body.model).toBe('anthropic/claude-sonnet-4.5');
  });

  it('parses JSON wrapped in a code fence', async () => {
    const f = fake(() => reply('```json\n' + JSON.stringify(offer) + '\n```'));
    expect(await createOpenRouterLlm({ apiKey: KEY, fetch: f.fetch }).extractOffer('r')).toEqual(offer);
  });

  it.each([['not json at all'], ['{"title":"Dev"}'], ['']])('bad content %j -> LLM_BAD_OUTPUT', async (content) => {
    const f = fake(() => reply(content));
    await expect(createOpenRouterLlm({ apiKey: KEY, fetch: f.fetch }).extractOffer('r')).rejects.toThrow('LLM_BAD_OUTPUT: extractOffer');
  });

  it('missing choices -> LLM_BAD_OUTPUT', async () => {
    const f = fake(() => new Response('{}', { status: 200 }));
    await expect(createOpenRouterLlm({ apiKey: KEY, fetch: f.fetch }).extractOffer('r')).rejects.toThrow('LLM_BAD_OUTPUT: extractOffer');
  });

  it.each([401, 500])('status %i -> LLM_UPSTREAM_ERROR without key or body', async (status) => {
    const f = fake(() => new Response(`provider said no for ${KEY} and prompt raw`, { status }));
    const err = await createOpenRouterLlm({ apiKey: KEY, fetch: f.fetch }).extractOffer('raw').catch((e: Error) => e);
    expect((err as Error).message).toBe(`LLM_UPSTREAM_ERROR: ${status}`);
    expect((err as Error).message).not.toContain(KEY);
    expect((err as Error).message).not.toContain('provider said');
  });
});

describe('mapRequirements payload', () => {
  it('sends facts without status', async () => {
    const f = fake(() => reply(JSON.stringify({ mappings: [] })));
    await createOpenRouterLlm({ apiKey: KEY, fetch: f.fetch }).mapRequirements([req], [{ ...fact, period: { start: '2020-01', end: null } }]);
    const user = f.sent().body.messages[1].content as string;
    expect(user).not.toContain('status');
    expect(JSON.parse(user).facts).toEqual([{ id: 'f1', type: 'skill', text: 'TypeScript', period: { start: '2020-01', end: null } }]);
  });
});
