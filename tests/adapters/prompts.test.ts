import { describe, it, expect } from 'vitest';
import { PROMPT_VERSION, prompts } from '@/adapters/llm/prompts';
import { masterSchema } from '@/adapters/llm/schemas';

describe('extractMaster prompt', () => {
  const p = prompts.extractMaster;
  it('states the skill granularity rule', () => {
    expect(p).toContain('exactly one `skill` fact for each technology, tool or language NAMED in the text');
    expect(p).toContain('canonical name');
    expect(p).toContain('do not duplicate a skill');
    expect(p).toContain('never group different technologies into one fact');
    expect(p).toContain('order they first appear');
  });
  it('keeps the role, education and period rules', () => {
    expect(p).toContain('"Job title — Company"');
    expect(p).toContain('always type education');
    expect(p).toContain('YYYY-MM');
  });
  it('the prompt version was bumped past the pre-granularity prompt', () => expect(PROMPT_VERSION).toBeGreaterThanOrEqual(2));
});

describe('masterSchema', () => {
  it('accepts one skill per technology with the section and period it came from', () => {
    const ok = masterSchema.safeParse({
      profile: { name: 'Ana Rivera', headline: '', contactLine: '' },
      facts: [
        { type: 'skill', text: 'TypeScript', section: 'Skills', tags: [] },
        { type: 'skill', text: 'PostgreSQL', section: 'Skills', tags: [] },
        { type: 'role', text: 'Developer — Orbit Labs', section: 'Experience', period: { start: '2021-06', end: null }, tags: [] },
      ],
    });
    expect(ok.success).toBe(true);
  });
  it('rejects a fact without a type', () => {
    expect(masterSchema.safeParse({ profile: { name: '', headline: '', contactLine: '' }, facts: [{ text: 'x', section: 's', tags: [] }] }).success).toBe(false);
  });
});
