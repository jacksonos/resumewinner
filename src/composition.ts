import { createAnthropicLlm } from '@/adapters/anthropicLlm';
import { cachedLlm } from '@/adapters/cachedLlm';
import { createOpenRouterLlm } from '@/adapters/openRouterLlm';
import { openStore } from '@/adapters/sqlite/db';
import { toDocx } from '@/adapters/render/docx';
import { toHtml } from '@/adapters/render/html';
import { toMarkdown } from '@/adapters/render/markdown';
import { toPdf } from '@/adapters/render/pdf';
import type { ExportDeps } from '@/application/exportVersion';
import type { LlmPort, Store } from '@/application/ports';

export function selectProvider(env: Record<string, string | undefined>): 'openrouter' | 'anthropic' {
  const p = env.LLM_PROVIDER;
  if (p === 'openrouter' || p === 'anthropic') return p;
  return env.OPENROUTER_API_KEY ? 'openrouter' : 'anthropic';
}

/** `CAREER_VAULT_DB` (a file path or `:memory:`), default `data/vault.db`; blank counts as unset. */
export function resolveDbPath(env: Record<string, string | undefined>): string {
  return env.CAREER_VAULT_DB?.trim() || 'data/vault.db';
}

export interface Deps { store: Store; llm: LlmPort; exportsDir: string }

let deps: Deps | undefined;

export function getDeps(): Deps {
  if (!deps) {
    const store = openStore(resolveDbPath(process.env));
    const inner = selectProvider(process.env) === 'openrouter' ? createOpenRouterLlm({}) : createAnthropicLlm({});
    deps = { store, llm: cachedLlm(inner, store.cache), exportsDir: 'data/exports' };
  }
  return deps;
}

/** Test seam: inject fakes (or undefined to reset). */
export function setDepsForTests(d: Deps | undefined): void { deps = d; }

/** pdf=false skips launching a browser when only md/docx is requested. */
export const exportDeps = (store: Store, pdf = true): ExportDeps => ({
  store, toMarkdown, toDocx, ...(pdf ? { toPdf: (d) => toPdf(toHtml(d)) } : {}),
});
