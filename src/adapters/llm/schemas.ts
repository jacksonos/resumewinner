import { z } from 'zod';

const period = z.object({ start: z.string(), end: z.string().nullable() });
const factType = z.enum(['role', 'skill', 'project', 'education', 'certification', 'metric', 'achievement']);

export const masterSchema = z.object({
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
export const offerSchema = z.object({
  title: z.string(),
  company: z.string(),
  language: z.string(),
  requirements: z.array(z.object({ text: z.string(), kind: z.enum(['must', 'nice']), keywords: z.array(z.string()) })),
});
export const mappingsSchema = z.object({
  mappings: z.array(z.object({ requirementId: z.string(), coverage: z.enum(['covered', 'partial', 'gap']), factIds: z.array(z.string()) })),
});
export const bulletsSchema = z.object({
  bullets: z.array(z.object({
    section: z.enum(['summary', 'experience', 'project']),
    parentId: z.string().optional(),
    text: z.string(),
    factIds: z.array(z.string()),
  })),
});
export const entailsSchema = z.object({ ok: z.boolean(), unsupported: z.array(z.string()) });
