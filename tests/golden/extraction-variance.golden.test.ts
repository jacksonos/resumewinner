import { readFileSync, writeFileSync } from 'node:fs';
import { resolve } from 'node:path';
import { describe, expect, it } from 'vitest';
import { createLlmFromEnv } from '@/adapters/llm/providers';
import { openStore } from '@/adapters/sqlite/db';
import { importMaster } from '@/application/importMaster';
import { hasKey } from './_helpers';

// Opt-in meter: how much does the master extraction vary between identical runs? Sends ONLY the synthetic fixture to the configured
// provider, never personal data. No threshold assertions: it prints, and does not explode.
const RUNS = Math.max(1, Number(process.env.GOLDEN_VARIANCE_RUNS) || 5);
// Running through `npm run test:golden:variance` is itself the opt-in (no cross-platform env syntax needed); otherwise set GOLDEN_VARIANCE=1.
const on = process.env.GOLDEN_VARIANCE === '1' || process.env.npm_lifecycle_event === 'test:golden:variance';
if (hasKey && !on) console.warn('extraction variance meter skipped: set GOLDEN_VARIANCE=1 to run it (GOLDEN_VARIANCE_RUNS, default 5)');

const median = (xs: number[]) => { const s = [...xs].sort((a, b) => a - b); const m = s.length >> 1; return s.length % 2 ? s[m]! : (s[m - 1]! + s[m]!) / 2; };
const jaccard = (a: Set<string>, b: Set<string>) => {
  const inter = [...a].filter((x) => b.has(x)).length;
  const union = new Set([...a, ...b]).size;
  return union ? inter / union : 1;
};
const norm = (s: string) => s.toLowerCase().replace(/\s+/g, ' ').trim();

describe.skipIf(!hasKey || !on)('Extraction variance (real model, synthetic fixture)', () => {
  it(`imports the fixture ${RUNS} times without cache and reports the spread`, async () => {
    const cv = readFileSync(resolve(__dirname, 'fixtures/synthetic-intermediate-es.md'), 'utf8');
    const llm = createLlmFromEnv(process.env); // no cache on purpose: every run must hit the model
    const rows: Record<string, number>[] = [];
    const texts: Set<string>[] = [];
    for (let i = 0; i < RUNS; i++) {
      const store = openStore(':memory:'); // a fresh vault each run
      await importMaster({ store, llm }, cv);
      const facts = store.facts.all();
      const by: Record<string, number> = {};
      for (const f of facts) by[f.type] = (by[f.type] ?? 0) + 1;
      rows.push({ run: i + 1, total: facts.length, roles: by.role ?? 0, ...by });
      texts.push(new Set(facts.map((f) => `${f.type}|${norm(f.text)}`)));
    }
    console.table(rows);

    const stats = (key: string) => {
      const xs = rows.map((r) => r[key] ?? 0);
      return { metric: key, min: Math.min(...xs), max: Math.max(...xs), spread: Math.max(...xs) - Math.min(...xs), median: median(xs) };
    };
    const types = [...new Set(rows.flatMap((r) => Object.keys(r)).filter((k) => k !== 'run' && k !== 'total' && k !== 'roles'))];
    const table = ['total', 'roles', ...types].map(stats);
    console.table(table);

    const pairs: number[] = [];
    for (let i = 0; i < texts.length; i++) for (let j = i + 1; j < texts.length; j++) pairs.push(jaccard(texts[i]!, texts[j]!));
    const meanJaccard = pairs.length ? pairs.reduce((a, b) => a + b, 0) / pairs.length : 1;
    const identical = pairs.every((p) => p === 1);
    console.log(`fact text sets identical across runs: ${identical}; mean Jaccard: ${meanJaccard.toFixed(3)}`);

    const reportPath = process.env.GOLDEN_REPORT_PATH;
    if (reportPath) writeFileSync(reportPath, JSON.stringify({ runs: RUNS, rows, stats: table, meanJaccard, identical }, null, 2));
    expect(rows).toHaveLength(RUNS); // structural only
  }, 30 * 60_000);
});
