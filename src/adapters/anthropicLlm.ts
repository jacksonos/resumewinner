import Anthropic from '@anthropic-ai/sdk';
import { z } from 'zod';
import type { LlmPort } from '../application/ports';
import { mappingFacts, prompts } from './llm/prompts';
import { bulletsSchema, entailsSchema, mappingsSchema, masterSchema, offerSchema } from './llm/schemas';

export const ANTHROPIC_MODELS = { extract: 'claude-haiku-5-5', reason: 'claude-sonnet-5-5' } as const;
const HAIKU = ANTHROPIC_MODELS.extract;
const SONNET = ANTHROPIC_MODELS.reason;

/** Minimal slice of the Anthropic client we use; tests inject a fake. */
export interface LlmClient {
  messages: { create(params: any): Promise<{ content: { type: string; name?: string; input?: unknown }[] }> }; // eslint-disable-line @typescript-eslint/no-explicit-any
}

export function createAnthropicLlm(opts: { apiKey?: string; client?: LlmClient; temperature?: number }): LlmPort {
  const apiKey = opts.apiKey ?? process.env.ANTHROPIC_API_KEY;
  let client = opts.client;

  /** One forced tool call; the tool's input is the structured answer, validated with zod. */
  async function call<S extends z.ZodType>(method: string, model: string, system: string, user: unknown, schema: S): Promise<z.infer<S>> {
    if (!client) {
      if (!apiKey) throw new Error('LLM_NOT_CONFIGURED');
      client = new Anthropic({ apiKey }) as unknown as LlmClient;
    }
    const res = await client.messages.create({
      model,
      max_tokens: 8192,
      temperature: opts.temperature ?? 0,
      system,
      tools: [{ name: 'result', description: 'Return the structured result.', input_schema: z.toJSONSchema(schema) }],
      tool_choice: { type: 'tool', name: 'result' },
      messages: [{ role: 'user', content: typeof user === 'string' ? user : JSON.stringify(user) }],
    });
    const block = res.content.find((b) => b.type === 'tool_use' && b.name === 'result');
    const parsed = schema.safeParse(block?.input);
    if (!parsed.success) throw new Error(`LLM_BAD_OUTPUT: ${method}`);
    return parsed.data;
  }

  return {
    extractMaster: (markdown) => call('extractMaster', HAIKU, prompts.extractMaster, markdown, masterSchema),
    extractOffer: (raw) => call('extractOffer', HAIKU, prompts.extractOffer, raw, offerSchema),
    mapRequirements: async (reqs, facts) =>
      (await call('mapRequirements', SONNET, prompts.mapRequirements, { requirements: reqs, facts: mappingFacts(facts) }, mappingsSchema)).mappings,
    writeBullets: async (input) => (await call('writeBullets', SONNET, prompts.writeBullets, input, bulletsSchema)).bullets,
    entails: (b, facts) => call('entails', SONNET, prompts.entails, { bullet: b, facts }, entailsSchema),
  };
}
