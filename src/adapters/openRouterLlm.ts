import { z } from 'zod';
import type { LlmPort } from '../application/ports';
import { mappingFacts, prompts } from './llm/prompts';
import { bulletsSchema, entailsSchema, mappingsSchema, masterSchema, offerSchema } from './llm/schemas';

const DEFAULT_BASE_URL = 'https://openrouter.ai/api/v1';

const RETRYABLE = new Set([429, 502, 503]);
const MAX_ATTEMPTS = 3;

/** Models change on OpenRouter; verify slugs on openrouter.ai/models. */
export function createOpenRouterLlm(opts: {
  apiKey?: string; baseUrl?: string; fetch?: typeof fetch; models?: { extract?: string; reason?: string }; structured?: 'tools' | 'json_schema';
  sleep?: (ms: number) => Promise<void>;
}): LlmPort {
  const structured = opts.structured ?? (process.env.OPENROUTER_STRUCTURED === 'json_schema' ? 'json_schema' : 'tools');
  const e = process.env.OPENROUTER_REASONING_EFFORT;
  const effort = e === 'low' || e === 'medium' || e === 'high' ? e : undefined;
  const apiKey = opts.apiKey ?? process.env.OPENROUTER_API_KEY;
  const url = `${(opts.baseUrl || process.env.OPENROUTER_BASE_URL || DEFAULT_BASE_URL).replace(/\/+$/, '')}/chat/completions`;
  const doFetch =opts.fetch ?? fetch;
  const sleep = opts.sleep ?? ((ms: number) => new Promise<void>((r) => setTimeout(r, ms)));
  const extract = opts.models?.extract || process.env.OPENROUTER_MODEL_EXTRACT || 'anthropic/claude-haiku-4.5';
  const reason = opts.models?.reason || process.env.OPENROUTER_MODEL_REASON || 'anthropic/claude-sonnet-4.5';

  async function call<S extends z.ZodType>(method: string, model: string, system: string, user: unknown, schema: S): Promise<z.infer<S>> {
    if (!apiKey) throw new Error('LLM_NOT_CONFIGURED');
    const jsonSchema = z.toJSONSchema(schema);
    const payload = JSON.stringify({
          model,
          max_tokens: 16384, // reasoning tokens count against this
          temperature: 0,
          seed: 42,
          reasoning: { exclude: true, ...(effort ? { effort } : {}) },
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
    let res: Response | undefined;
    for (let attempt = 1; ; attempt++) {
      let failure: string;
      let retryAfter: number | undefined;
      try {
        res = await doFetch(url, {
          method: 'POST',
          headers: { Authorization: `Bearer ${apiKey}`, 'Content-Type': 'application/json' },
          body: payload,
        });
        if (res.ok) break;
        failure = String(res.status);
        if (!RETRYABLE.has(res.status)) throw new Error(`LLM_UPSTREAM_ERROR: ${failure}`);
        const ra = Number(res.headers.get('retry-after'));
        if (Number.isFinite(ra) && ra > 0) retryAfter = ra * 1000;
      } catch (err) {
        if (err instanceof Error && err.message.startsWith('LLM_UPSTREAM_ERROR')) throw err;
        failure = 'network'; // never forward the cause: it could echo request details
      }
      if (attempt >= MAX_ATTEMPTS) throw new Error(`LLM_UPSTREAM_ERROR: ${failure}`);
      await sleep(Math.min(retryAfter ?? 1000 * 2 ** (attempt - 1), 30_000));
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
