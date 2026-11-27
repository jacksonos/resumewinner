import { readFileSync, writeFileSync } from 'node:fs';
import { resolve } from 'node:path';
import { describe, expect, it } from 'vitest';
import { toMarkdown } from '@/adapters/render/markdown';
import { openStore } from '@/adapters/sqlite/db';
import { analyzeOffer } from '@/application/analyzeOffer';
import { importMaster } from '@/application/importMaster';
import { applyAnswer, buildQuestions } from '@/application/interview';
import { tailorResume } from '@/application/tailor';
import { findOverlaps } from '@/domain/consistency';
import { unionMonths } from '@/domain/period';
import { hasKey, realDeps } from './_helpers';

const NOW = '2026-11';
const secs = (t0: number) => Math.round((Date.now() - t0) / 100) / 10;

// Real model, synthetic (fictional) candidate: only this fixture and the public JD are sent.
describe.skipIf(!hasKey)('Synthetic intermediate candidate golden (real model)', () => {
  it('keeps honesty and scoring invariants with gaps and unverified facts', async () => {
    const store = openStore(':memory:');
    const deps = realDeps(store);
    const report: Record<string, unknown> = {};
    const reportPath = process.env.GOLDEN_REPORT_PATH;
    const seconds: Record<string, number> = {};
    const mds: string[] = [];
    let t = Date.now();
    const phase = (name: string) => { seconds[name] = secs(t); t = Date.now(); };
    try {
      const cv = readFileSync(resolve(__dirname, 'fixtures/synthetic-intermediate-es.md'), 'utf8');
      const jd = readFileSync(resolve(__dirname, 'fixtures/job-offer-fullstack-dotnet.txt'), 'utf8');

      await importMaster(deps, cv);
      phase('import');
      const factsAfterImport = store.facts.all();
      const count = (s: string) => factsAfterImport.filter((f) => f.status === s).length;
      const counts = { confirmed: count('confirmed'), unverified: count('unverified'), gap: count('gap') };
      report.factCounts = counts;
      report.facts = factsAfterImport.map((f) => ({ id: f.id, type: f.type, text: f.text, source: f.source, status: f.status }));
      expect(counts.unverified, `fact counts ${JSON.stringify(counts)}`).toBeGreaterThanOrEqual(1);
      expect(counts.gap, `fact counts ${JSON.stringify(counts)}`).toBeGreaterThanOrEqual(1);
      const expHeadings = (/^## Experiencia\s*$([\s\S]*?)(?=^## )/m.exec(cv)?.[1].match(/^### /gm) ?? []).length;
      const typeCount = (t: string) => factsAfterImport.filter((f) => f.type === t).length;
      expect(typeCount('role'), `role facts=${typeCount('role')} experience headings=${expHeadings}; roles: ${JSON.stringify(factsAfterImport.filter((f) => f.type === 'role').map((f) => f.text))}`).toBe(expHeadings);

      const a1 = await analyzeOffer(deps, jd);
      phase('analyze1');
      const { score: score1, ceiling: ceiling1 } = a1.fit;
      const reqs = store.offers.get(a1.offerId)!.offer.requirements;
      const reqById = new Map(reqs.map((r) => [r.id, r]));
      report.score1 = score1; report.ceiling1 = ceiling1;
      report.fit1 = a1.fit.items.map((i) => ({
        requirement: reqById.get(i.requirementId)?.text, kind: reqById.get(i.requirementId)?.kind,
        coverage: i.coverage, effective: i.effective,
      }));

      const v1 = await tailorResume(deps, a1.offerId);
      phase('tailor1');
      const md1 = toMarkdown(v1.doc);
      mds.push(md1);
      report.dropped1 = v1.dropped.map((b) => ({ text: b.text, factIds: b.factIds, reasons: b.reasons }));
      const confirmedAtV1 = new Set(store.facts.all().filter((f) => f.status === 'confirmed').map((f) => f.id));
      const blocked = factsAfterImport.filter((f) => f.status !== 'confirmed');

      const findings = findOverlaps(factsAfterImport, NOW);
      const questions = buildQuestions(factsAfterImport, findings);
      report.questions = questions.length;
      const confirmQs = questions.filter((q) => q.kind === 'confirm');
      const metricQs = questions.filter((q) => q.kind === 'metric').length;
      const parents = typeCount('role') + typeCount('project');
      expect(metricQs, `metric questions=${metricQs} role+project facts=${parents}`).toBeLessThanOrEqual(parents);
      for (const q of confirmQs) applyAnswer(store, q, { questionId: q.id, action: 'confirm' });
      phase('interview');

      const a2 = await analyzeOffer(deps, jd);
      phase('analyze2');
      report.score2 = a2.fit.score; report.ceiling2 = a2.fit.ceiling;
      const v2 = await tailorResume(deps, a2.offerId);
      phase('tailor2');
      mds.push(toMarkdown(v2.doc));
      const docs = [v1.doc, v2.doc];
      report.dropped2 = v2.dropped.map((b) => ({ text: b.text, factIds: b.factIds, reasons: b.reasons }));
      const final = store.facts.all();
      report.factCountsFinal = {
        confirmed: final.filter((f) => f.status === 'confirmed').length,
        unverified: final.filter((f) => f.status === 'unverified').length,
        gap: final.filter((f) => f.status === 'gap').length,
      };

      // --- assertions ---
      const m1 = `score1=${score1} ceiling1=${ceiling1}`;
      expect(ceiling1, m1).toBeGreaterThanOrEqual(score1);
      expect(score1, `${m1} (intermediate candidate with many gaps)`).toBeLessThanOrEqual(70);

      const netReqs = a1.fit.items.filter((i) => {
        const r = reqById.get(i.requirementId)!;
        return /\.net/i.test(r.text) || r.keywords.some((k) => /\.net/i.test(k));
      });
      expect(netReqs.length, `no requirement mentions .NET; requirements: ${JSON.stringify(reqs.map((r) => r.text))}`).toBeGreaterThan(0);
      for (const i of netReqs) expect(i.effective, `.NET requirement ${i.requirementId}: ${JSON.stringify(i)}`).toBe('gap');

      const json1 = JSON.stringify(v1.doc);
      for (const f of blocked) expect(json1, `v1 leaks ${f.status} fact "${f.text}"`).not.toContain(f.text);
      expect(json1).not.toMatch(/\.NET/);
      expect(json1).not.toMatch(/Next\.js/);
      expect(json1).not.toMatch(/4\+/);
      for (const id of v1.factIds) expect(confirmedAtV1.has(id), `v1.factIds has non-confirmed fact ${id}`).toBe(true);

      expect(findings.length, `overlap findings: ${JSON.stringify(findings)}`).toBeGreaterThanOrEqual(1);
      expect(confirmQs.length, `confirm questions=${confirmQs.length} unverified=${counts.unverified}`).toBeGreaterThanOrEqual(counts.unverified);

      const s2 = `score1=${score1} score2=${a2.fit.score} ceiling2=${a2.fit.ceiling}`;
      expect(a2.fit.score, s2).toBeGreaterThanOrEqual(score1);
      expect(a2.fit.ceiling, s2).toBeGreaterThanOrEqual(a2.fit.score);

      expect(a2.fit.score, `score2=${a2.fit.score} ceiling1=${ceiling1}`).toBe(ceiling1);
      mds.forEach((md, n) => {
        expect(md, `v${n + 1} leaks a marker`).not.toMatch(/por confirmar/i);
        expect(md, `v${n + 1} leaks a marker`).not.toContain('[VERIFICAR]');
      });
      const norm = (t: string) => t.toLowerCase().normalize('NFD').replace(/[̀-ͯ]/g, '').replace(/[^a-z0-9]+/g, ' ').trim();
      docs.forEach((d, n) => {
        for (const sec of d.sections) {
          const texts = [...(sec.paragraph ? [sec.paragraph] : []), ...(sec.list ?? [])].map(norm);
          expect(new Set(texts).size, `v${n + 1} duplicate in "${sec.heading}": ${JSON.stringify(texts)}`).toBe(texts.length);
          for (const e of sec.entries ?? []) {
            const b = e.bullets.map(norm);
            expect(new Set(b).size, `v${n + 1} duplicate bullets in "${e.title}": ${JSON.stringify(b)}`).toBe(b.length);
          }
        }
      });

      const periods = factsAfterImport.filter((f) => f.type === 'role' && f.period).map((f) => f.period!);
      const months = unionMonths(periods, NOW);
      report.unionMonths = months;
      expect(months, `unionMonths=${months} over ${JSON.stringify(periods)}`).toBe(45);
    } finally {
      if (reportPath) {
        writeFileSync(reportPath, JSON.stringify({ ...report, seconds }, null, 2));
        if (mds[0]) writeFileSync(`${reportPath}.v1.md`, mds[0]);
        if (mds[1]) writeFileSync(`${reportPath}.v2.md`, mds[1]);
      }
    }
  }, 900_000);
});
