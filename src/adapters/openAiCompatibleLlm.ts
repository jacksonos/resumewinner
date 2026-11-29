import { z } from 'zod';
import type { LlmPort } from '../application/ports';
import { mappingFacts, prompts } from './llm/prompts';
import { bulletsSchema, entailsSchema, mappingsSchema, masterSchema, offerSchema } from './llm/schemas';

const RETRYABLE = new Set([429, 502, 503]);
const DEFAULT_MAX_RETRIES = 3;
const MAX_BACKOFF_MS = 60_000; // exponential backoff cap per attempt
const MAX_RETRY_AFTER_MS = 300_000; // a server-provided Retry-After is honoured, up to a sanity cap

export interface OpenAiCompatibleOptions {
  baseUrl: string;
  /** Empty = not configured (every call rejects LLM_NOT_CONFIGURED), unless `requireKey` is false (local servers). */
  apiKey: string;
  models: { extract: string; reason: string };
  temperature: number;
  structured: 'tools' | 'json_schema';
  /** Sent only when defined: not every model accepts it. */
  reasoningEffort?: 'low' | 'medium' | 'high';
  extraHeaders?: Record<string, string>;
  /** Provider preset name; 'openrouter' also gets its `reasoning` object. */
  providerName: string;
  requireKey?: boolean;
  /** Retries after the first attempt (LLM_MAX_RETRIES); 0 = never retry. */
  maxRetries?: number;
  fetch?: typeof fetch;
  sleep?: (ms: number) => Promise<void>;
}

/** One adapter for every provider that speaks the OpenAI chat-completions format (OpenRouter, Groq, OpenAI, LiteLLM, Ollama...). */
export function createOpenAiCompatibleLlm(opts: OpenAiCompatibleOptions): LlmPort {
  const { structured, temperature, reasoningEffort: effort } = opts;
  const url = `${opts.baseUrl.replace(/\/+$/, '')}/chat/completions`;
  const doFetch = opts.fetch ?? fetch;
  const sleep = opts.sleep ?? ((ms: number) => new Promise<void>((r) => setTimeout(r, ms)));
  const { extract, reason } = opts.models;
  const requireKey = opts.requireKey ?? true;
  const maxRetries = opts.maxRetries ?? DEFAULT_MAX_RETRIES;

  async function call<S extends z.ZodType>(method: string, model: string, system: string, user: unknown, schema: S): Promise<z.infer<S>> {
    if (requireKey && !opts.apiKey) throw new Error('LLM_NOT_CONFIGURED');
    const jsonSchema = z.toJSONSchema(schema);
    const payload = JSON.stringify({
      model,
      max_tokens: 16384, // reasoning tokens count against this
      temperature,
      seed: 42,
      ...(opts.providerName === 'openrouter'
        ? { reasoning: { exclude: true, ...(effort ? { effort } : {}) } }
        : effort ? { reasoning_effort: effort } : {}),
      ...(structured === 'tools'
        ? {
            tools: [{ type: 'function', function: { name: 'result', description: 'Return the structured result', parameters: jsonSchema } }],
            tool_choice: { type: 'function', function: { name: 'result' } },
          }
        : { response_format: { type: 'json_schema', json_schema: { name: 'result', strict: true, schema: jsonSchema } } }),
      messages: [
        { role: 'system', content: system },
        { role: 'user', content: typeof user === 'string' ? user : JSON.stringify(user) },
      ],
    });
    const headers = { ...(opts.apiKey ? { Authorization: `Bearer ${opts.apiKey}` } : {}), 'Content-Type': 'application/json', ...opts.extraHeaders };
    let res: Response | undefined;
    for (let attempt = 1; ; attempt++) {
      let failure: string;
      let retryAfter: number | undefined;
      try {
        res = await doFetch(url, { method: 'POST', headers, body: payload });
        if (res.ok) break;
        failure = String(res.status);
        if (!RETRYABLE.has(res.status)) throw new Error(`LLM_UPSTREAM_ERROR: ${failure}`);
        const ra = Number(res.headers.get('retry-after'));
        if (Number.isFinite(ra) && ra > 0) retryAfter = ra * 1000;
      } catch (err) {
        if (err instanceof Error && err.message.startsWith('LLM_UPSTREAM_ERROR')) throw err;
        failure = 'network'; // never forward the cause: it could echo request details
      }
      if (attempt > maxRetries) throw new Error(`LLM_UPSTREAM_ERROR: ${failure}`);
      await sleep(retryAfter !== undefined ? Math.min(retryAfter, MAX_RETRY_AFTER_MS) : Math.min(1000 * 2 ** (attempt - 1), MAX_BACKOFF_MS));
    }
    const bad = () => new Error(`LLM_BAD_OUTPUT: ${method}`);
    const body: unknown = await res.json().catch(() => null);
    const msg = (body as { choices?: { message?: { content?: unknown; tool_calls?: { function?: { arguments?: unknown } }[] } }[] } | null)?.choices?.[0]?.message;
    // Tools mode: prefer the tool call arguments, fall back to JSON in content. A truncated (finish_reason length) reply has neither.
    const toolArgs = structured === 'tools' ? msg?.tool_calls?.[0]?.function?.arguments : undefined;
    const content = typeof toolArgs === 'string' ? toolArgs : msg?.content;
    if (typeof content !== 'string') throw bad();
    let json: unknown;
    try {
      json = JSON.parse(content.trim().replace(/^```(?:json)?\s*/i, '').replace(/\s*```$/, ''));
    } catch {
      throw bad();
    }
    const parsed = schema.safeParse(json);
    if (!parsed.success) throw bad();
    return parsed.data;
  }

  return {
    extractMaster: (markdown) => call('extractMaster', extract, prompts.extractMaster, markdown, masterSchema),
    extractOffer: (raw) => call('extractOffer', extract, prompts.extractOffer, raw, offerSchema),
    mapRequirements: async (reqs, facts) =>
      (await call('mapRequirements', reason, prompts.mapRequirements, { requirements: reqs, facts: mappingFacts(facts) }, mappingsSchema)).mappings,
    writeBullets: async (input) => (await call('writeBullets', reason, prompts.writeBullets, input, bulletsSchema)).bullets,
    entails: (b, facts) => call('entails', reason, prompts.entails, { bullet: b, facts }, entailsSchema),
  };
}
