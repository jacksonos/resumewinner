import { createAnthropicLlm } from '@/adapters/anthropicLlm';
import { cachedLlm } from '@/adapters/cachedLlm';
import { openStore } from '@/adapters/sqlite/db';
import { toDocx } from '@/adapters/render/docx';
import { toHtml } from '@/adapters/render/html';
import { toMarkdown } from '@/adapters/render/markdown';
import { toPdf } from '@/adapters/render/pdf';
import type { ExportDeps } from '@/application/exportVersion';
import type { LlmPort, Store } from '@/application/ports';

export interface Deps { store: Store; llm: LlmPort; exportsDir: string }

let deps: Deps | undefined;

export function getDeps(): Deps {
  if (!deps) {
    const store = openStore('data/vault.db');
    deps = { store, llm: cachedLlm(createAnthropicLlm({}), store.cache), exportsDir: 'data/exports' };
  }
  return deps;
}

/** Test seam: inject fakes (or undefined to reset). */
export function setDepsForTests(d: Deps | undefined): void { deps = d; }

export const exportDeps = (store: Store): ExportDeps => ({
  store, toMarkdown, toDocx, toPdf: (d) => toPdf(toHtml(d)),
});
