import { createAnthropicLlm } from '@/adapters/anthropicLlm';
import { cachedLlm } from '@/adapters/cachedLlm';
import { createOpenRouterLlm } from '@/adapters/openRouterLlm';
import { selectProvider } from '@/composition';
import type { Store } from '@/application/ports';

export const hasKey = Boolean(process.env.ANTHROPIC_API_KEY || process.env.OPENROUTER_API_KEY);

export function realDeps(store: Store) {
  const inner = selectProvider(process.env) === 'openrouter' ? createOpenRouterLlm({}) : createAnthropicLlm({});
  return { store, llm: cachedLlm(inner, store.cache) };
}
