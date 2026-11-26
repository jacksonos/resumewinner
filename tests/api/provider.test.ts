import { describe, it, expect } from 'vitest';
import { selectProvider } from '@/composition';

describe('selectProvider', () => {
  it('defaults to anthropic', () => expect(selectProvider({})).toBe('anthropic'));
  it('picks openrouter when only OPENROUTER_API_KEY is set', () =>
    expect(selectProvider({ OPENROUTER_API_KEY: 'k' })).toBe('openrouter'));
  it('prefers openrouter when both keys are set and no override', () =>
    expect(selectProvider({ OPENROUTER_API_KEY: 'k', ANTHROPIC_API_KEY: 'a' })).toBe('openrouter'));
  it('LLM_PROVIDER overrides the key heuristic', () => {
    expect(selectProvider({ OPENROUTER_API_KEY: 'k', LLM_PROVIDER: 'anthropic' })).toBe('anthropic');
    expect(selectProvider({ ANTHROPIC_API_KEY: 'a', LLM_PROVIDER: 'openrouter' })).toBe('openrouter');
  });
  it('ignores an unknown LLM_PROVIDER value', () =>
    expect(selectProvider({ LLM_PROVIDER: 'nope', OPENROUTER_API_KEY: 'k' })).toBe('openrouter'));
});
