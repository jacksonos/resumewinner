# Career Vault MVP Implementation Plan

> **For agentic workers:** REQUIRED SUB-SKILL: Use superpowers:subagent-driven-development (recommended) or superpowers:executing-plans to implement this plan task-by-task. Steps use checkbox (`- [ ]`) syntax for tracking.

**Goal:** A local-first Next.js app where Ana imports `master-cv-es.md` into a fact vault, confirms facts, pastes a job offer, gets an honest fit report, and exports a tailored resume built only from confirmed facts.

**Architecture:** Hexagonal. `domain` (pure rules: periods, fit, verify) ← `application` (use cases against ports) ← `adapters` (SQLite/Drizzle, Anthropic, docx/HTML renderers) ← `src/app` (thin pages and route handlers). Use cases are tested with an in-memory DB and a `FakeLlm`; the real LLM is only exercised by one gated golden test.

**Tech Stack:** Next.js (App Router) + TypeScript, Vitest, better-sqlite3 + drizzle-orm, zod, @anthropic-ai/sdk, docx, marked, playwright (PDF print).

**Spec:** `docs/superpowers/specs/2026-11-25-career-vault-design.md`

## Global Constraints

- Repo root `C:\Users\user\Documents\projects\career-vault`; Node 22; commands assume npm.
- `src/domain/**` and `src/application/**` import no framework, DB or SDK code (only `ports.ts` interfaces).
- A fact whose `status !== 'confirmed'` never appears in a rendered resume, and never counts toward `score` (only toward `ceiling`).
- Offer Fit score: weights must=3, nice=1; coverage covered=1, partial=0.5, gap=0; `score = round(100·Σw·c / Σw)`.
- LLM mapping/extraction calls use temperature 0 and are cached in SQLite by sha256 of their input.
- Models: `claude-haiku-5-5` for extraction, `claude-sonnet-5-5` for mapping, tailoring and entailment. Key from `ANTHROPIC_API_KEY`.
- Resume output: single column, standard headings, no tables/images; language follows the offer. docx design: Calibri, accent `#1F4E79`, name 22–24pt, caps letter-spaced section headings with bottom border, dates right-aligned, real bullets, hyperlinks.
- Data stays local: `data/` (SQLite file + exports) and `.env.local` are git-ignored; `DELETE /api/data` wipes DB and exports.
- Commits: Conventional Commits. Per Ana's global CLAUDE.md, no `Co-Authored-By: Claude` and no "Generated with Claude Code" lines.

## Review Focus

- Offer text empty or whitespace → HTTP 400, nothing stored (Task 11).
- Offer yields zero requirements → error `NO_REQUIREMENTS`, never a score of 0/100 from divide-by-zero (Task 7).
- Importing the same master twice → no duplicate facts, and facts Ana already confirmed/rejected keep their status (Task 5).
- Numbers formatted differently (`3 000` vs `3000`, `3,5` vs `3.5`) must match in the verifier (Task 3).
- `ANTHROPIC_API_KEY` missing → vault, interview and facts pages still work; LLM routes return a readable 503 `LLM_NOT_CONFIGURED`, not a stack trace (Task 10, 11).

---

### Task 1: Scaffold, shared types, period math

**Files:**
- Create: project via `npx create-next-app@latest . --ts --app --src-dir --eslint --no-tailwind --use-npm`, then `npm i better-sqlite3 drizzle-orm zod @anthropic-ai/sdk docx marked` and `npm i -D vitest drizzle-kit @types/better-sqlite3 playwright`
- Create: `vitest.config.ts`, `.env.example` (`ANTHROPIC_API_KEY=`), `.gitignore` additions (`data/`, `.env.local`), `src/domain/types.ts`, `src/domain/period.ts`
- Test: `tests/domain/period.test.ts`

**Interfaces:**
- Produces (`src/domain/types.ts`):
  ```ts
  export type FactType = 'role'|'skill'|'project'|'education'|'certification'|'metric'|'achievement';
  export type FactStatus = 'confirmed'|'unverified'|'gap';
  export interface Period { start: string; end: string | null }   // 'YYYY-MM'; null = present
  export interface Fact { id: string; type: FactType; text: string; source: string;
    status: FactStatus; period?: Period; parentId?: string; evidenceNote?: string; tags: string[] }
  export interface Profile { name: string; headline: string; contactLine: string }
  export interface Requirement { id: string; text: string; kind: 'must'|'nice'; keywords: string[] }
  export interface Mapping { requirementId: string; coverage: 'covered'|'partial'|'gap'; factIds: string[] }
  export interface FitItem extends Mapping { effective: 'covered'|'partial'|'gap' }
  export interface FitReport { items: FitItem[]; score: number; ceiling: number }
  export interface Bullet { section: 'summary'|'experience'|'project'; parentId?: string; text: string; factIds: string[] }
  ```
- Produces (`period.ts`): `unionMonths(periods: Period[], now: string): number` (inclusive months, overlaps counted once); `yearsMonths(total: number): { years: number; months: number }`.

- [ ] **Step 1: Write the failing tests** in `period.test.ts`
  - `unionMonths([{start:'2021-12',end:'2022-12'}], '2026-11') === 13`
  - overlapping `[2024-12..2025-01]` + `[2025-01..2026-07]` → 20
  - `end: null` with `now='2026-11'` and `start='2026-07'` → 5
  - Ana's six periods (Fibra Co 2021-12..2022-12, Hospital 2023-03..2023-09, Fibra Labs 2024-12..2025-01, Andes Bank 2025-01..2026-07, Nexa Corp 2025-06..2026-05, Orbit 2026-07..null) at `now='2026-11'` → 44, `yearsMonths(44)` → `{years:3, months:8}`
  - `start` after `end` → throws `Error('INVALID_PERIOD')`
- [ ] **Step 2:** `npx vitest run tests/domain/period.test.ts` → FAIL (module missing).
- [ ] **Step 3:** Implement `unionMonths` by converting to month indexes, sorting, merging overlapping or adjacent intervals.
- [ ] **Step 4:** Run the test → PASS. Add `"test": "vitest run"` to package.json scripts.
- [ ] **Step 5:** `git init` (if needed) and commit `chore: scaffold career-vault with period math`.

---

### Task 2: Consistency findings and Offer Fit scoring

**Files:**
- Create: `src/domain/consistency.ts`, `src/domain/fit.ts`
- Test: `tests/domain/consistency.test.ts`, `tests/domain/fit.test.ts`

**Interfaces:**
- Consumes: `Fact`, `Requirement`, `Mapping`, `FitReport` from Task 1.
- Produces:
  ```ts
  export interface Finding { kind: 'overlap'|'years'; factIds: string[]; message: string }
  export function findOverlaps(facts: Fact[], now: string): Finding[]   // role facts with periods overlapping another role
  export function computeFit(reqs: Requirement[], mappings: Mapping[], facts: Fact[]): FitReport
  ```

- [ ] **Step 1: Failing tests.**
  - `findOverlaps`: Andes Bank (2025-01..2026-07) vs Nexa Corp Bank One (2025-06..2026-02) → one finding listing both ids; non-overlapping roles → `[]`.
  - `computeFit` with 2 must + 1 nice: req A covered by a `confirmed` fact, req B covered only by an `unverified` fact, req C (nice) `gap` → `score === 43`, `ceiling === 86`, item B has `coverage:'covered'`, `effective:'gap'`.
  - `partial` counts 0.5: one must `partial` backed by confirmed → `score === 50`.
  - Mapping missing for a requirement → treated as gap.
  - `computeFit([], [], [])` throws `Error('NO_REQUIREMENTS')`.
  - Same input twice → deep-equal output.
- [ ] **Step 2:** Run → FAIL.
- [ ] **Step 3:** Implement. `effective` = `coverage` if at least one `factIds` fact is confirmed, else `'gap'`; `ceiling` treats `unverified` facts as confirmed; `gap`-status facts count for neither.
- [ ] **Step 4:** Run → PASS.
- [ ] **Step 5:** Commit `feat(domain): consistency findings and deterministic fit score`.

---

### Task 3: Deterministic bullet verifier

**Files:**
- Create: `src/domain/verify.ts`
- Test: `tests/domain/verify.test.ts`

**Interfaces:**
- Consumes: `Bullet`, `Fact`.
- Produces: `verifyBullet(b: Bullet, facts: Map<string, Fact>): { ok: boolean; reasons: string[] }`

- [ ] **Step 1: Failing tests.**
  - all ids exist and confirmed, numbers `⊆` facts' numbers → `ok`.
  - unknown id → reason contains `UNKNOWN_FACT`.
  - id of an `unverified` fact → `NOT_CONFIRMED`.
  - bullet "más de 4 años" with facts containing no `4` → `NUMBER_NOT_IN_FACTS:4`.
  - `3 000` in bullet vs `3000` in fact → ok; `3,5` vs `3.5` → ok.
  - bullet with empty `factIds` → `NO_FACTS`.
- [ ] **Step 2:** Run → FAIL.
- [ ] **Step 3:** Implement: extract `/\d+(?:[ .,]\d+)*/g` tokens, normalize by dropping spaces and replacing `,` with `.`.
- [ ] **Step 4:** Run → PASS. **Step 5:** Commit `feat(domain): deterministic bullet verifier`.

---

### Task 4: Ports, SQLite repositories, cache, delete-all

**Files:**
- Create: `src/application/ports.ts`, `src/adapters/sqlite/schema.ts`, `src/adapters/sqlite/db.ts`, `src/adapters/sqlite/repos.ts`, `tests/fakes/fakeLlm.ts` (completed in Tasks 5–8 as the LLM methods land)
- Test: `tests/adapters/repos.test.ts`

**Interfaces:**
- Produces (`ports.ts`):
  ```ts
  export interface FactRepo { upsertMany(f: Fact[]): void; all(): Fact[]; get(id: string): Fact|undefined;
    setStatus(id: string, s: FactStatus): void; update(id: string, patch: Partial<Pick<Fact,'text'|'evidenceNote'>>): void }
  export interface ProfileRepo { get(): Profile|undefined; set(p: Profile): void }
  export interface Offer { id: string; title: string; company: string; language: string; raw: string; requirements: Requirement[] }
  export interface OfferRepo { save(o: Offer, fit: FitReport): void; get(id: string): { offer: Offer; fit: FitReport }|undefined; list(): Offer[] }
  export interface ResumeVersion { id: string; offerId: string; createdAt: string; doc: ResumeDoc; factIds: string[]; dropped: Bullet[] }
  export interface VersionRepo { save(v: ResumeVersion): void; get(id: string): ResumeVersion|undefined; list(): ResumeVersion[] }
  export interface CacheRepo { get(key: string): string|undefined; set(key: string, value: string): void }
  export interface Store { facts: FactRepo; profile: ProfileRepo; offers: OfferRepo; versions: VersionRepo; cache: CacheRepo; wipe(): void }
  ```
  (`ResumeDoc` is defined in Task 8 in `src/domain/resumeDoc.ts`; import type only.)
- Produces: `openStore(path: string): Store` in `db.ts` (`':memory:'` allowed; creates tables on open via Drizzle migrate or `CREATE TABLE IF NOT EXISTS`).

- [ ] **Step 1: Failing tests** against `openStore(':memory:')`: facts round-trip incl. `period`, `tags`; `setStatus` persists; offer+fit round-trip; cache get/set; `wipe()` leaves every table empty.
- [ ] **Step 2:** Run → FAIL. **Step 3:** Implement schema (JSON columns for `period`, `tags`, `requirements`, `fit`, `doc`) and repos. **Step 4:** Run → PASS.
- [ ] **Step 5:** Commit `feat(adapters): sqlite store with repos, cache and wipe`.

---

### Task 5: Import master → vault (idempotent)

**Files:**
- Create: `src/application/importMaster.ts`, `src/domain/statusRules.ts`
- Modify: `src/application/ports.ts` (add `LlmPort`), `tests/fakes/fakeLlm.ts`
- Test: `tests/application/importMaster.test.ts`, `tests/domain/statusRules.test.ts`

**Interfaces:**
- Produces (`ports.ts`):
  ```ts
  export interface ExtractedFact { type: FactType; text: string; section: string; period?: Period; parentText?: string; tags: string[] }
  export interface LlmPort {
    extractMaster(markdown: string): Promise<{ profile: Profile; facts: ExtractedFact[] }>;
    // methods added in later tasks: extractOffer, mapRequirements, writeBullets, entails
  }
  ```
- Produces: `statusFromSource(section: string, text: string): FactStatus` — section matching `/brechas|gaps/i` → `gap`; text containing `[VERIFICAR]` or `por confirmar` (case-insensitive) → `unverified`; else `confirmed` (builder's call: the master is Ana's own document).
- Produces: `factId(type: FactType, text: string): string` = first 12 hex of sha1 of `type + '|' + normalized text`; `importMaster(deps: { llm: LlmPort; store: Store }, markdown: string): Promise<{ added: number; kept: number }>`.

- [ ] **Step 1: Failing tests.** `statusFromSource` three cases. `importMaster` with `FakeLlm.extractMaster` returning 3 facts → store has 3, profile saved. Run twice → still 3, `added` 0 on second run. After `setStatus(id,'gap')`, re-import → that fact stays `gap`. `parentText` resolves to the `parentId` of the matching role fact.
- [ ] **Step 2:** Run → FAIL. **Step 3:** Implement: ids from `factId`; existing ids are skipped (never overwritten). **Step 4:** Run → PASS.
- [ ] **Step 5:** Commit `feat(application): idempotent master import with status rules`.

---

### Task 6: Interviewer (deterministic questions)

**Files:**
- Create: `src/application/interview.ts`
- Test: `tests/application/interview.test.ts`

**Interfaces:**
- Consumes: `Store`, `Finding`, `findOverlaps`.
- Produces:
  ```ts
  export interface Question { id: string; factId: string; kind: 'confirm'|'metric'|'consistency'; prompt: string }
  export function buildQuestions(facts: Fact[], findings: Finding[]): Question[]
  export type Answer = { questionId: string; action: 'confirm' } | { questionId: string; action: 'reject' } | { questionId: string; action: 'edit'; text: string }
  export function applyAnswer(store: Store, q: Question, a: Answer): void
  ```
  Rules: each `unverified` fact → one `confirm` question; each `confirmed` role/project fact with no child `metric` fact → one `metric` question ("Any real number for …?"); each overlap finding → one `consistency` question. `confirm` → status `confirmed`; `reject` → `gap`; `edit` → update text then `confirmed`; for `metric` questions `edit` inserts a new `metric` fact (`confirmed`, `parentId` = the role) instead.

- [ ] **Step 1: Failing tests** for each question kind (counts and `kind`), and each answer action's effect on the store.
- [ ] **Step 2:** Run → FAIL. **Step 3:** Implement (question id = `kind:factId`). **Step 4:** Run → PASS.
- [ ] **Step 5:** Commit `feat(application): deterministic interview questions and answers`.

---

### Task 7: Offer analysis → fit report

**Files:**
- Create: `src/application/analyzeOffer.ts`
- Modify: `src/application/ports.ts` (LlmPort), `tests/fakes/fakeLlm.ts`
- Test: `tests/application/analyzeOffer.test.ts`

**Interfaces:**
- Add to `LlmPort`:
  ```ts
  extractOffer(raw: string): Promise<{ title: string; company: string; language: string; requirements: Omit<Requirement,'id'>[] }>;
  mapRequirements(reqs: Requirement[], facts: Fact[]): Promise<Mapping[]>;
  ```
- Produces: `analyzeOffer(deps: { llm: LlmPort; store: Store }, raw: string): Promise<{ offerId: string; fit: FitReport }>`; requirement ids = `r1..rn` in order.

- [ ] **Step 1: Failing tests** with `FakeLlm`: 2 requirements, one backed by a confirmed fact → expected score from Task 2 rules, offer persisted with fit. Zero requirements → rejects with `NO_REQUIREMENTS` and nothing persisted. Only `confirmed` and `unverified` facts are sent to `mapRequirements` (`gap` facts excluded) — assert via the fake's recorded call.
- [ ] **Step 2:** Run → FAIL. **Step 3:** Implement: extract → assign ids → map → `computeFit` → `store.offers.save`. **Step 4:** Run → PASS.
- [ ] **Step 5:** Commit `feat(application): offer analysis and fit persistence`.

---

### Task 8: Tailored resume with verifier loop

**Files:**
- Create: `src/domain/resumeDoc.ts`, `src/application/tailor.ts`
- Modify: `src/application/ports.ts` (LlmPort), `tests/fakes/fakeLlm.ts`
- Test: `tests/application/tailor.test.ts`

**Interfaces:**
- `resumeDoc.ts`:
  ```ts
  export interface Entry { title: string; org?: string; dateline?: string; bullets: string[] }
  export interface ResumeDoc { name: string; headline: string; contactLine: string;
    sections: { heading: string; paragraph?: string; list?: string[]; entries?: Entry[] }[] }
  ```
- Add to `LlmPort`:
  ```ts
  writeBullets(input: { requirements: Requirement[]; facts: Fact[]; language: string; feedback?: { bullet: Bullet; reasons: string[] }[] }): Promise<Bullet[]>;
  entails(b: Bullet, facts: Fact[]): Promise<{ ok: boolean; unsupported: string[] }>;
  ```
- Produces: `tailorResume(deps: { llm: LlmPort; store: Store }, offerId: string): Promise<ResumeVersion>`.

- [ ] **Step 1: Failing tests** with `FakeLlm`:
  - verified bullets appear in the doc under the correct role entry; roles ordered by period desc.
  - A bullet citing an `unverified` fact is dropped and listed in `version.dropped`; the first retry gets `feedback` with the reason, a second failure drops it.
  - A bullet that passes Task 3 but fails `entails` is dropped.
  - Education, certifications and skills are rendered from `confirmed` facts verbatim; no `unverified`/`gap` fact text appears anywhere in `JSON.stringify(doc)`.
  - Summary bullet containing "4+ años" (number absent from facts) never reaches the doc.
- [ ] **Step 2:** Run → FAIL. **Step 3:** Implement: select confirmed facts relevant by fit items (`covered|partial`), call `writeBullets`, verify each (`verifyBullet` then `entails`), retry failures once, assemble `ResumeDoc` deterministically, save the version. **Step 4:** Run → PASS.
- [ ] **Step 5:** Commit `feat(application): tailored resume generation with verification`.

---

### Task 9: Renderers, export, register

**Files:**
- Create: `src/adapters/render/markdown.ts`, `src/adapters/render/docx.ts`, `src/adapters/render/html.ts`, `src/adapters/render/pdf.ts`, `src/application/exportVersion.ts`
- Test: `tests/adapters/render.test.ts`

**Interfaces:**
- Produces: `toMarkdown(doc: ResumeDoc): string`; `toHtml(doc: ResumeDoc): string`; `toDocx(doc: ResumeDoc): Promise<Buffer>`; `toPdf(html: string): Promise<Buffer>` (Playwright `page.pdf`, A4); `exportVersion(deps, versionId: string, dir: string): Promise<{ folder: string; files: string[] }>` writing `<dir>/YYYY-MM-DD_HHmm_<title-slug>_<company-slug>/CV.{md,docx,pdf}`.

- [ ] **Step 1: Failing tests:** `toMarkdown` of a fixture doc → exact expected string; `toHtml` contains no `<table>`/`<img>`; `toDocx` buffer begins with `PK` and unzipped `document.xml` contains the name and every bullet text; `exportVersion` creates the folder with the three files (PDF step skipped when `process.env.SKIP_PDF`).
- [ ] **Step 2:** Run → FAIL. **Step 3:** Implement renderers using the docx design in Global Constraints; HTML reuses the same structure with print CSS. **Step 4:** Run → PASS; open one exported PDF and docx and check by eye that it is ≤ 2 pages and the date column aligns.
- [ ] **Step 5:** Commit `feat(adapters): markdown, docx and pdf resume renderers`.

---

### Task 10: Anthropic adapter and cached LLM

**Files:**
- Create: `src/adapters/anthropicLlm.ts`, `src/adapters/cachedLlm.ts`
- Test: `tests/adapters/cachedLlm.test.ts`

**Interfaces:**
- Produces: `createAnthropicLlm(opts: { apiKey?: string }): LlmPort` — throws `Error('LLM_NOT_CONFIGURED')` at call time (not at import) when no key; every method uses tool-use / JSON output validated with zod; `temperature: 0`.
- Produces: `cachedLlm(inner: LlmPort, cache: CacheRepo): LlmPort` caching `extractOffer` and `mapRequirements` under `sha256(method + JSON.stringify(args))`.

- [ ] **Step 1: Failing tests** for `cachedLlm` with a counting fake: second identical call → `inner` called once; changed fact text → miss. `createAnthropicLlm({}).extractOffer('x')` rejects with `LLM_NOT_CONFIGURED`.
- [ ] **Step 2:** Run → FAIL. **Step 3:** Implement. Model per method per Global Constraints; prompts instruct "use only the provided facts; never add numbers or technologies". **Step 4:** Run → PASS.
- [ ] **Step 5:** Commit `feat(adapters): anthropic llm with caching`.

---

### Task 11: Route handlers and pages

**Files:**
- Create: `src/composition.ts` (single `getDeps()` wiring `openStore('data/vault.db')`, `cachedLlm(createAnthropicLlm(...))`), route handlers under `src/app/api/**`, pages under `src/app/**`
- Test: `tests/api/routes.test.ts` (call handlers directly with `Request`, `FakeLlm`, in-memory store via an injectable `getDeps`)

**Interfaces:**
- Routes: `POST /api/import` (`{markdown}`) · `GET /api/facts`, `PATCH /api/facts/[id]` (`{status?|text?}`) · `GET /api/interview`, `POST /api/interview/answer` (`Answer`) · `POST /api/offers` (`{raw}`) → `{offerId, fit}` · `GET /api/offers/[id]` · `POST /api/offers/[id]/tailor` → `ResumeVersion` · `GET /api/versions/[id]/export?format=md|docx|pdf` · `GET /api/versions` · `DELETE /api/data`.
- Errors: 400 `{error:'EMPTY_OFFER'|'NO_REQUIREMENTS'}`, 503 `{error:'LLM_NOT_CONFIGURED'}`.
- Pages: `/vault` (facts by status, edit/confirm/reject), `/interview` (one question at a time), `/offers/new` (paste offer), `/offers/[id]` (fit table requirement × evidence, score, ceiling, "tailor" button), `/versions` (register + downloads). Plain, functional UI; no design pass in the MVP.

- [ ] **Step 1: Failing tests:** `POST /api/offers` with `"   "` → 400 `EMPTY_OFFER`, store empty; offer with zero requirements → 400 `NO_REQUIREMENTS`; missing key → 503 `LLM_NOT_CONFIGURED` while `GET /api/facts` still 200; `DELETE /api/data` → facts, offers and versions all empty.
- [ ] **Step 2:** Run → FAIL. **Step 3:** Implement handlers as thin wrappers over the use cases; pages call the routes. **Step 4:** Run tests → PASS; `npm run dev`, import a small markdown, click through vault → interview → new offer → tailor → download, using the real key.
- [ ] **Step 5:** Commit `feat(app): api routes and pages for the vault flow`.

---

### Task 12: Golden test and README

**Files:**
- Create: `tests/golden/real-cv.golden.test.ts`, `tests/golden/fixtures/job-offer-fullstack-dotnet.txt` (the pasted Acme JD), `README.md`
- Modify: `package.json` (`"test:golden": "vitest run tests/golden"`)

- [ ] **Step 1: Write the golden test** (skipped unless `ANTHROPIC_API_KEY` is set): import `../master-cv-repo/master-cv-es.md`, analyze the Acme JD, tailor, then assert: `fit.score` between 55 and 80 and `ceiling >= score`; the markdown has no `/4\+/`, no `Java 25`; if the `Next.js` fact is not `confirmed`, the resume text lacks "Next.js"; `unionMonths` over imported role periods is 44 or 45 months; running `analyzeOffer` twice yields identical `fit`.
- [ ] **Step 2:** `npm run test:golden` with a key → PASS. Record the actual numbers in the README; if the date-union differs from 44–45, reconcile against `master-cv-es.md` periods before loosening the assertion.
- [ ] **Step 3:** README: what it is, setup (`.env.local`), the flow, the "never claims unconfirmed facts" rule, delete-all.
- [ ] **Step 4:** Commit `docs: golden test and readme`.

---

## Self-review notes
- Spec coverage: vault (T4–5), interviewer (T6), fit + honest ceiling (T2, T7), tailored-from-confirmed + verifier (T3, T8), exports + register (T9, T11), privacy/wipe (T4, T11), golden checks (T12). Resume Health score, interview prep, tracker are explicitly "later" in the spec and have no task.
- Builder's calls flagged: import marks unmarked master content `confirmed`; interviewer is deterministic (no LLM); `better-sqlite3` native module (if install fails on Windows, switch to Node's built-in `node:sqlite` behind the same `Store` interface).
