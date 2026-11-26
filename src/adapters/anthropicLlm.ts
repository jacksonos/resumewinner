import Anthropic from '@anthropic-ai/sdk';
import { z } from 'zod';
import type { LlmPort } from '../application/ports';

const HAIKU = 'claude-haiku-5-5';
const SONNET = 'claude-sonnet-5-5';

/** Minimal slice of the Anthropic client we use; tests inject a fake. */
export interface LlmClient {
  messages: { create(params: any): Promise<{ content: { type: string; name?: string; input?: unknown }[] }> }; // eslint-disable-line @typescript-eslint/no-explicit-any
}

const period = z.object({ start: z.string(), end: z.string().nullable() });
const factType = z.enum(['role', 'skill', 'project', 'education', 'certification', 'metric', 'achievement']);

const masterSchema = z.object({
  profile: z.object({ name: z.string(), headline: z.string(), contactLine: z.string() }),
  facts: z.array(z.object({
    type: factType,
    text: z.string(),
    section: z.string(),
    period: period.optional(),
    parentText: z.string().optional(),
    tags: z.array(z.string()),
  })),
});
const offerSchema = z.object({
  title: z.string(),
  company: z.string(),
  language: z.string(),
  requirements: z.array(z.object({ text: z.string(), kind: z.enum(['must', 'nice']), keywords: z.array(z.string()) })),
});

const mappingsSchema = z.object({
  mappings: z.array(z.object({ requirementId: z.string(), coverage: z.enum(['covered', 'partial', 'gap']), factIds: z.array(z.string()) })),
});
const bulletsSchema = z.object({
  bullets: z.array(z.object({
    section: z.enum(['summary', 'experience', 'project']),
    parentId: z.string().optional(),
    text: z.string(),
    factIds: z.array(z.string()),
  })),
});
const entailsSchema = z.object({ ok: z.boolean(), unsupported: z.array(z.string()) });

const GROUNDED = 'Use only the provided facts; never add numbers, technologies, years or claims that are not in them.';

export function createAnthropicLlm(opts: { apiKey?: string; client?: LlmClient }): LlmPort {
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
      temperature: 0,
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
    extractMaster: (markdown) => call('extractMaster', HAIKU,
      'Extract the candidate profile and every atomic fact (role, skill, project, education, certification, metric, achievement) from this master CV markdown. ' +
      'For each fact set `section` to the exact markdown heading the line came from. Copy text faithfully; do not invent or embellish anything. Periods are YYYY-MM, end null if current.',
      markdown, masterSchema),
    extractOffer: (raw) => call('extractOffer', HAIKU,
      'Extract the job title, company, the offer language (ISO code such as "es" or "en") and the requirements from this job offer. ' +
      'Each requirement is one atomic skill or condition, kind "must" if required and "nice" if desirable, with a few lowercase keywords. Do not invent requirements.',
      raw, offerSchema),
    mapRequirements: async (reqs, facts) => (await call('mapRequirements', SONNET,
      `${GROUNDED} For each requirement decide coverage: "covered" if the facts fully show it, "partial" if they only show part of it, "gap" if they do not. ` +
      'List in factIds only ids of the provided facts that support it (empty for gap). Return one mapping per requirement.',
      { requirements: reqs, facts }, mappingsSchema)).mappings,
    writeBullets: async (input) => (await call('writeBullets', SONNET,
      `${GROUNDED} Write concise resume bullets tailored to the requirements, in the language given in "language". ` +
      'Every bullet must cite in factIds the ids of the provided facts it is based on (never empty), and set section (summary, experience or project) and parentId (the role or project fact id) when applicable. ' +
      'If "feedback" is present, fix each listed bullet according to its reasons.',
      input, bulletsSchema)).bullets,
    entails: (b, facts) => call('entails',  SONNET,
      `${GROUNDED} Decide whether the bullet is fully supported by the provided facts. Set ok=false and list in unsupported every number, technology, year or claim in the bullet that the facts do not state.`,
      { bullet: b, facts }, entailsSchema),
  };
}
