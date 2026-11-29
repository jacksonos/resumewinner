import { configuredProviders, createLlmFromEnv } from '@/adapters/llm/providers';
import type { Store } from '@/application/ports';

/** Any provider configured (key, or LLM_BASE_URL for a custom/local one). */
export const hasKey = configuredProviders(process.env).length > 0;

/** The same wiring the app uses (composition.ts), with the response cache. */
export function realDeps(store: Store) {
  return { store, llm: createLlmFromEnv(process.env, { cache: store.cache }) };
}
