import { existsSync, readFileSync } from 'node:fs';
import { resolve } from 'node:path';
import { describe, expect, it } from 'vitest';
import { createAnthropicLlm } from '@/adapters/anthropicLlm';
import { cachedLlm } from '@/adapters/cachedLlm';
import { createOpenRouterLlm } from '@/adapters/openRouterLlm';
import { selectProvider } from '@/composition';
import { toMarkdown } from '@/adapters/render/markdown';
import { openStore } from '@/adapters/sqlite/db';
import { analyzeOffer } from '@/application/analyzeOffer';
import { importMaster } from '@/application/importMaster';
import { tailorResume } from '@/application/tailor';
import { unionMonths } from '@/domain/period';

const masterPath = process.env.GOLDEN_REAL_CV_PATH ? resolve(process.env.GOLDEN_REAL_CV_PATH) : undefined;
const hasKey = Boolean(process.env.ANTHROPIC_API_KEY || process.env.OPENROUTER_API_KEY);
const hasMaster = Boolean(masterPath && existsSync(masterPath));
// Explicit opt-in: this test sends the real CV to the configured model provider.
const optIn = process.env.GOLDEN_REAL_CV === '1';
if (hasKey && !optIn) console.warn('real-CV golden skipped: set GOLDEN_REAL_CV=1 to send your real CV to the model provider');
else if (hasKey && !hasMaster) console.warn(`real-CV golden skipped: set GOLDEN_REAL_CV_PATH to your master CV markdown (${masterPath ?? 'unset'})`);

// Real model, real SQLite (in memory). Skipped without a key, without GOLDEN_REAL_CV_PATH or without GOLDEN_REAL_CV=1.
describe.skipIf(!hasKey || !hasMaster || !optIn)('Real CV golden (real model)', () => {
  it('keeps the honesty and scoring invariants', async () => {
    const store = openStore(':memory:');
    const inner = selectProvider(process.env) === 'openrouter' ? createOpenRouterLlm({}) : createAnthropicLlm({});
    const deps = { store, llm: cachedLlm(inner, store.cache) };

    await importMaster(deps, readFileSync(masterPath!, 'utf8'));
    const jd = readFileSync(resolve(__dirname, 'fixtures/job-offer-fullstack-dotnet.txt'), 'utf8');
    const { offerId, fit } = await analyzeOffer(deps, jd);

    expect(fit.score).toBeGreaterThanOrEqual(55);
    expect(fit.score).toBeLessThanOrEqual(80);
    expect(fit.ceiling).toBeGreaterThanOrEqual(fit.score);

    const md = toMarkdown((await tailorResume(deps, offerId)).doc);
    expect(md).not.toMatch(/4\+/);
    expect(md).not.toContain('Java 25');

    const facts = store.facts.all();
    const nextFacts = facts.filter((f) => /next\.?js/i.test(f.text));
    if (!nextFacts.some((f) => f.status === 'confirmed')) expect(md).not.toContain('Next.js');

    const periods = facts.filter((f) => f.type === 'role' && f.period).map((f) => f.period!);
    const months = unionMonths(periods, '2026-11');
    expect([44, 45], `measured unionMonths = ${months} over ${JSON.stringify(periods)}`).toContain(months);

    const again = await analyzeOffer(deps, jd);
    expect(again.fit).toEqual(fit);
  }, 600_000);
});
