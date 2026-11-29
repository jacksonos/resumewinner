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
const PAUSE_MS = Math.max(0, Number(process.env.GOLDEN_VARIANCE_PAUSE_MS) || 0); // wait between runs (rate-limited plans)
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
/** Only the LLM_* code of an error, never its text: it could carry request details. */
const codeOf = (e: unknown) => { const c = e instanceof Error ? e.message.split(':')[0]! : ''; return /^LLM_[A-Z_]+$/.test(c) ? c : 'UNKNOWN_ERROR'; };
const sleep = (ms: number) => new Promise<void>((r) => setTimeout(r, ms));

type Row = { run: number; error?: string; [k: string]: number | string | undefined };

/** Table, stats and JSON from the runs so far (successful ones only). Called after every run so nothing is lost. */
function report(rows: Row[], texts: Set<string>[]) {
  console.table(rows);
  const ok = rows.filter((r) => !r.error);
  const num = (r: Row, k: string) => (typeof r[k] === 'number' ? (r[k] as number) : 0);
  const types = [...new Set(ok.flatMap((r) => Object.keys(r)).filter((k) => !['run', 'error', 'total', 'roles'].includes(k)))];
  const table = ok.length
    ? ['total', 'roles', ...types].map((metric) => {
        const xs = ok.map((r) => num(r, metric));
        return { metric, min: Math.min(...xs), max: Math.max(...xs), spread: Math.max(...xs) - Math.min(...xs), median: median(xs) };
      })
    : [];
  if (table.length) console.table(table);
  const pairs: number[] = [];
  for (let i = 0; i < texts.length; i++) for (let j = i + 1; j < texts.length; j++) pairs.push(jaccard(texts[i]!, texts[j]!));
  const meanJaccard = pairs.length ? pairs.reduce((a, b) => a + b, 0) / pairs.length : null;
  const identical = pairs.length ? pairs.every((p) => p === 1) : null;
  console.log(`successful runs: ${ok.length}/${rows.length}; fact text sets identical: ${identical}; mean Jaccard: ${meanJaccard === null ? 'n/a' : meanJaccard.toFixed(3)}`);
  const reportPath = process.env.GOLDEN_REPORT_PATH;
  if (reportPath) writeFileSync(reportPath, JSON.stringify({ runs: RUNS, pauseMs: PAUSE_MS, rows, stats: table, meanJaccard, identical }, null, 2));
}

describe.skipIf(!hasKey || !on)('Extraction variance (real model, synthetic fixture)', () => {
  it(`imports the fixture ${RUNS} times without cache and reports the spread`, async () => {
    const cv = readFileSync(resolve(__dirname, 'fixtures/synthetic-intermediate-es.md'), 'utf8');
    const llm = createLlmFromEnv(process.env); // no cache on purpose: every run must hit the model
    const rows: Row[] = [];
    const texts: Set<string>[] = []; // successful runs only
    let lastError = '';
    for (let i = 0; i < RUNS; i++) {
      if (i > 0 && PAUSE_MS > 0) await sleep(PAUSE_MS);
      const store = openStore(':memory:'); // a fresh vault each run
      try {
        await importMaster({ store, llm }, cv);
        const facts = store.facts.all();
        const by: Record<string, number> = {};
        for (const f of facts) by[f.type] = (by[f.type] ?? 0) + 1;
        rows.push({ run: i + 1, total: facts.length, roles: by.role ?? 0, ...by });
        texts.push(new Set(facts.map((f) => `${f.type}|${norm(f.text)}`)));
      } catch (e) {
        lastError = codeOf(e);
        rows.push({ run: i + 1, error: lastError });
      }
      report(rows, texts); // partial report after every run
    }
    expect(texts.length, `no successful run out of ${RUNS}; last error: ${lastError}`).toBeGreaterThan(0);
  }, 3 * 60 * 60_000);
});
