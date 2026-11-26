import { z } from 'zod';
import type { LlmPort } from '../application/ports';
import { prompts } from './llm/prompts';
import { bulletsSchema, entailsSchema, mappingsSchema, masterSchema, offerSchema } from './llm/schemas';

const URL = 'https://openrouter.ai/api/v1/chat/completions';

/** Models change on OpenRouter; verify slugs on openrouter.ai/models. */
export function createOpenRouterLlm(opts: {
  apiKey?: string; fetch?: typeof fetch; models?: { extract?: string; reason?: string }; structured?: 'tools' | 'json_schema';
}): LlmPort {
  const structured = opts.structured ?? (process.env.OPENROUTER_STRUCTURED === 'json_schema' ? 'json_schema' : 'tools');
  const e = process.env.OPENROUTER_REASONING_EFFORT;
  const effort = e === 'low' || e === 'medium' || e === 'high' ? e : undefined;
  const apiKey = opts.apiKey ?? process.env.OPENROUTER_API_KEY;
  const doFetch = opts.fetch ?? fetch;
  const extract = opts.models?.extract || process.env.OPENROUTER_MODEL_EXTRACT || 'anthropic/claude-haiku-4.5';
  const reason = opts.models?.reason || process.env.OPENROUTER_MODEL_REASON || 'anthropic/claude-sonnet-4.5';

  async function call<S extends z.ZodType>(method: string, model: string, system: string, user: unknown, schema: S): Promise<z.infer<S>> {
    if (!apiKey) throw new Error('LLM_NOT_CONFIGURED');
    const jsonSchema = z.toJSONSchema(schema);
    let res: Response;
    try {
      res = await doFetch(URL, {
        method: 'POST',
        headers: { Authorization: `Bearer ${apiKey}`, 'Content-Type': 'application/json' },
        body: JSON.stringify({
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
        }),
      });
    } catch {
      throw new Error('LLM_UPSTREAM_ERROR: network'); // never forward the cause: it could echo request details
    }
    if (!res.ok) throw new Error(`LLM_UPSTREAM_ERROR: ${res.status}`);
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
      (await call('mapRequirements', reason, prompts.mapRequirements, { requirements: reqs, facts }, mappingsSchema)).mappings,
    writeBullets: async (input) => (await call('writeBullets', reason, prompts.writeBullets, input, bulletsSchema)).bullets,
    entails: (b, facts) => call('entails', reason, prompts.entails, { bullet: b, facts }, entailsSchema),
  };
}
