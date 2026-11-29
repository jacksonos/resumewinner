<div align="center">

# Career Vault

**Your career facts, confirmed once. A resume for each offer — honest line by line.**

Unconfirmed facts never reach a resume, and every generated bullet cites the evidence that supports it.

[![Next.js](https://img.shields.io/badge/Next.js-16-000000?logo=nextdotjs&logoColor=white)](https://nextjs.org)
[![TypeScript](https://img.shields.io/badge/TypeScript-5-3178C6?logo=typescript&logoColor=white)](https://www.typescriptlang.org/)
[![Tests](https://img.shields.io/badge/tests-217%20passing-176B47)](#testing)
[![Node](https://img.shields.io/badge/Node-22%2B-5FA04E?logo=nodedotjs&logoColor=white)](https://nodejs.org/)
[![Data](https://img.shields.io/badge/data-local%20SQLite-003B57?logo=sqlite&logoColor=white)](#data-and-privacy)

[Quick start](#quick-start) · [How it works](#how-it-works) · [Resume Health](#resume-health) · [Architecture](#architecture) · [API](#http-api) · [Testing](#testing) · [Status](#status-and-limitations)

</div>

---

Most "AI resume optimizers" are asked to maximize a match score, so they fill gaps with plausible-sounding claims: a number that was never measured, a technology that was never used, a year more of experience than you have. You find out about it in the interview.

Career Vault takes the opposite constraint. It keeps a private vault of structured career facts, and only facts you have confirmed can appear in a resume or count toward a score. Everything else is surfaced as a question or an explicit gap. The result is a resume you can defend line by line — and a fit score you can reproduce.

## Why it exists

- **Confirmed or nothing.** A fact is `confirmed`, `unverified` or `gap`. Unconfirmed facts are excluded from scoring and output by the domain rules, not by prompt instructions.
- **The score is computed, not opined.** The model extracts requirements and maps them to evidence. Weighted coverage is calculated in code, so identical input produces an identical score.
- **Gaps become questions.** A missing qualification is never papered over; the interview asks about it instead.
- **Every claim is traceable.** Generated bullets carry the ids of the facts that support them, and the fit table prints those ids next to the evidence.
- **The data stays on your machine.** SQLite and exports live in `./data`; only the facts needed for a step are sent to the model provider you configure.

## Quick start

**Prerequisites:** Node.js 22 or newer, npm, and an API key for OpenRouter or Anthropic.

```bash
git clone https://github.com/jacksonos/resumewinner.git career-vault
cd career-vault

npm install
cp .env.example .env        # then set OPENROUTER_API_KEY or ANTHROPIC_API_KEY
npm run dev
```

Open <http://localhost:3000>. On first run the app creates `./data/vault.db`.

PDF export drives headless Chromium through Playwright. If the browser is not present:

```bash
npx playwright install chromium
```

The vault, interview and fact-editing screens work without a provider key. Import, offer analysis and tailoring need one; without it the API returns a readable `503 LLM_NOT_CONFIGURED` instead of a stack trace.

## How it works

```mermaid
flowchart LR
  A["Master CV<br/>(markdown)"] --> B["Fact vault<br/>confirmed · unverified · gap"]
  B --> C["Interview<br/>confirm, edit, reject"]
  C --> D["Job offer"]
  D --> E["Fit report<br/>score + honest ceiling"]
  E --> F["Tailored resume<br/>confirmed facts only"]
  F --> G["Export<br/>md · docx · pdf"]
  G --> H["Version register<br/>offer, date, facts used"]
```

1. **Import** your master CV in markdown. It is parsed into structured facts; markers such as `[VERIFICAR]` or a "Gaps" section demote facts to `unverified` or `gap`. Re-importing is idempotent and keeps the status you already set.
2. **Confirm** facts in a deterministic interview: confirm, edit or reject each unverified fact, supply a real number for a role, and resolve overlapping periods.
3. **Analyze** an offer. The model extracts requirements (`must` / `nice`) and maps each one to vault evidence as covered, partial or gap.
4. **Tailor** a resume. Only confirmed facts relevant to non-gap requirements are used; every bullet is verified before it reaches the document.
5. **Export** markdown, DOCX and PDF, and keep a version register recording the offer, the date and the fact ids used.

### Fact states

| State | Appears in a resume | Counts toward `score` | Counts toward `ceiling` |
|---|---|---|---|
| `confirmed` | Yes, with cited fact ids | Yes | Yes |
| `unverified` | Never | No | Yes |
| `gap` | Never | No | No |

The *honest ceiling* is the score you would have if every `unverified` fact were confirmed. It shows the real distance between "I cannot claim this yet" and "I am not a fit", without pretending the claim is already true.

### Fit score

```
score   = round(100 · Σ w·c / Σ w)   over confirmed evidence
ceiling = round(100 · Σ w·c / Σ w)   treating unverified evidence as confirmed

w = must: 3, nice: 1        c = covered: 1, partial: 0.5, gap: 0
```

Mapping calls use temperature 0 and are cached in SQLite under a SHA-256 of their input, so the same vault and offer reproduce the same number. A requirement with no mapping is a gap, and an offer with zero requirements is an error — never a divide-by-zero score.

### Bullet verification

A generated bullet must survive two independent checks:

1. **Deterministic check** — every cited fact id exists and is `confirmed`; every number in the bullet appears in at least one cited fact; no `[VERIFICAR]` or "por confirmar" marker remains.
2. **Entailment check** — the model must confirm that the bullet's claims are supported by the cited fact text, with no added technologies or achievements.

A failing bullet is regenerated once with the failure reasons as feedback. If it fails again it is dropped, and the reason is preserved in the version's `dropped` list for inspection. Near-duplicate bullets are removed after verification, in code.

## Resume Health

Resume Health runs deterministic rules over a generated resume and reports findings. There is no model call and no aggregate score: each finding names the rule that raised it, and each rule names its source (or says it is a project convention).

Open **Versions**, then expand the **Resume health** panel under any version; the report is fetched when you first open it. The same data is available at `GET /api/versions/:id/health`. The panel lists findings grouped by rule, every rule that was checked (including those that passed, so you can see what was covered), and what was **not** checked.

![Resume Health panel in light theme](docs/images/health-panel-light-1280.png)
![Resume Health panel in dark theme on a 390 px wide screen](docs/images/health-panel-dark-390.png)

| Rule id | What it checks | Type | Source | Heuristic |
|---|---|---|---|---|
| `entry-complete` | Each experience entry has a title, a dateline and a recognizable organization | sourced | NACE Resume Rubric (University of Nebraska Omaha copy) | Organization only: the document model has no separate field, so it looks for a separator in the title (` — `, ` \| `, ` @ `, `, `) |
| `bullet-action-verb` | Bullets in experience and projects do not open with a weak phrase (for example "responsible for", "in charge of"), a digit, a pronoun or an article | sourced | NACE Resume Rubric (University of Nebraska Omaha copy) | Yes: a short es/en list, not a verb detector |
| `quantified-bullets` | Share of experience and project bullets containing a digit; one `info` finding when it is below 30 % | sourced | Harvard FAS Mignone Center, "Create a strong resume" | No |
| `reverse-chronological` | Entries are ordered most recent first; datelines can be read; no gap longer than 6 months between consecutive entries | sourced | Harvard FAS Mignone Center, "Create a strong resume" | No |
| `contact-parseable` | The contact line contains a recognizable email and phone number | convention | None: a project convention | No |
| `spelling-grammar` | Not checked | not checked | n/a | Needs a dictionary or a language model; this tool uses neither |

Findings carry only a rule id and parameters; the interface (Spanish or English) turns them into sentences. "Present" and "actualidad" in datelines are resolved against a date passed into the checker, so the same resume and the same date always give the same report.

### What this does and does not claim

- It does **not** promise that a resume will pass any applicant tracking system, get an interview, or be good. A report with no findings only means no finding on the rules that were checked.
- The rules reflect career-services guidance (NACE, Harvard), not evidence that a resume advances in a hiring process. We found no peer-reviewed evidence that formatting alone causes automatic rejection; employers use knockout filters and ranking, and these rules do not model either.
- The thresholds (30 % of bullets with a number, a 6-month gap) are project decisions, not figures from the sources.
- The NACE quotes were verified on university-hosted copies of the rubric (Omaha, Scranton and Ohio Wesleyan), because the original NACE page could not be opened. The Harvard quotes were read on Harvard's own page.
- The date of the Omaha copy is not verified, so the source label carries none.

## Configuration

Pick one provider. With only `OPENROUTER_API_KEY` set, OpenRouter is used automatically; `LLM_PROVIDER=openrouter|anthropic` forces a choice.

| Variable | Default | Purpose |
|---|---|---|
| `LLM_PROVIDER` | auto-detect | `openrouter` or `anthropic` |
| `ANTHROPIC_API_KEY` | — | Anthropic SDK key |
| `OPENROUTER_API_KEY` | — | OpenRouter key |
| `OPENROUTER_BASE_URL` | `https://openrouter.ai/api/v1` | Any OpenAI-compatible chat completions endpoint: LiteLLM, a local proxy |
| `OPENROUTER_MODEL_EXTRACT` | `anthropic/claude-haiku-4.5` | Model for master and offer extraction |
| `OPENROUTER_MODEL_REASON` | `anthropic/claude-sonnet-4.5` | Model for mapping, bullets and entailment |
| `OPENROUTER_STRUCTURED` | `tools` | Structured output via forced tool call (`tools`) or `response_format` (`json_schema`) |
| `OPENROUTER_REASONING_EFFORT` | model default | `low`, `medium` or `high` |
| `CAREER_VAULT_DB` | `data/vault.db` | SQLite file path; `:memory:` keeps nothing on disk. Exports still go to `data/exports` |

Model slugs change over time; verify them on [openrouter.ai/models](https://openrouter.ai/models). Some free models do not list `response_format` among their supported parameters — use the default `OPENROUTER_STRUCTURED=tools` with those.

**Privacy:** prompts contain CV facts and offer text and are sent to the provider you choose. Review its data and logging policy before importing real data. Free endpoints may log or train on prompts; check your OpenRouter privacy settings first.

## Architecture

Next.js 16 (App Router) and React 19 on TypeScript, SQLite through Drizzle ORM, Zod for structured model output, and Playwright for PDF printing. The code is hexagonal: the domain is pure, and frameworks stay at the edge.

```mermaid
flowchart TB
  UI["src/app<br/>pages · route handlers · composition"]
  AD["src/adapters<br/>SQLite · LLM clients · renderers"]
  AP["src/application<br/>use cases · ports"]
  DO["src/domain<br/>pure rules"]
  UI --> AD
  UI --> AP
  AD --> AP
  AP --> DO
```

| Layer | Responsibility |
|---|---|
| `src/domain` | Pure rules: fact status, period unions, consistency findings, fit scoring, bullet verification, resume document shape. No framework, DB or SDK imports. |
| `src/application` | Use cases against ports (`LlmPort`, `Store`): import, interview, offer analysis, tailoring, export. |
| `src/adapters` | OpenRouter and Anthropic clients, response cache, SQLite via Drizzle, markdown/DOCX/HTML/PDF renderers. |
| `src/app` | App Router pages and thin route handlers; `src/composition.ts` wires the real stack and is the single test seam. |

```
src/
  domain/        pure rules — fit, periods, status, verifier, consistency
  application/   use cases behind ports
  adapters/      LLM clients, SQLite + Drizzle, renderers
  app/           pages, route handlers, i18n, design tokens
tests/
  domain/ application/ adapters/ api/ app/   unit and route tests
  golden/        end-to-end runs against a real model (gated)
docs/
  superpowers/   approved design and MVP implementation plan
```

**Data model:** `facts` (typed, with source, period and status), `profile`, `offers` (raw text, requirements, fit report), `versions` (resume document, fact ids used, dropped bullets) and `cache`. JSON columns hold the nested structures; no server is required beyond Next.js.

**Resume output:** single column, standard headings, no tables or images, language follows the offer. The DOCX uses real bullets, right-aligned dates and hyperlinks; the PDF is printed from the same HTML structure at A4.

## HTTP API

The browser UI talks to these route handlers; they are also usable directly.

| Method | Route | Description |
|---|---|---|
| `POST` | `/api/import` | Import a master CV (`{ markdown }`), idempotent |
| `GET` | `/api/facts` | List vault facts |
| `PATCH` | `/api/facts/:id` | Update `status` and/or `text` |
| `GET` | `/api/interview` | Current interview questions |
| `POST` | `/api/interview/answer` | Apply `confirm`, `reject` or `edit` |
| `GET` | `/api/offers` | List offers, newest first (insertion order; offers store no date): `id`, `title`, `company`, `language`, `requirements`, `score`, `ceiling` |
| `POST` | `/api/offers` | Analyze an offer (`{ raw }`) → `{ offerId, fit }` |
| `GET` | `/api/offers/:id` | Offer, requirements and fit report |
| `POST` | `/api/offers/:id/tailor` | Start tailoring → `202 { jobId }` |
| `GET` | `/api/tailor-jobs/:jobId` | Poll progress and result of a tailoring job |
| `GET` | `/api/versions` | Resume version register |
| `GET` | `/api/versions/:id/export?format=md\|docx\|pdf` | Download a rendered resume |
| `GET` | `/api/versions/:id/health` | Resume Health report: findings, rules with their sources, what was not checked |
| `DELETE` | `/api/data` | Wipe facts, offers, versions and exports |

Tailoring runs as a background job because verification makes one model call per bullet and a full run can take minutes. Errors are JSON with a stable code: `400 EMPTY_OFFER` / `NO_REQUIREMENTS`, `404 FACT_NOT_FOUND` / `OFFER_NOT_FOUND` / `VERSION_NOT_FOUND`, `503 LLM_NOT_CONFIGURED`.

## Testing

```bash
npm test                    # unit + route tests, no network
SKIP_PDF=1 npm test         # skip the browser-based PDF test
npm run test:golden         # end-to-end against the real model (needs a key)
```

The default suite contains **219 tests in 28 files**. Locally, 217 pass and the two real-model golden tests are skipped without a provider key. It covers the domain rules, use cases with an in-memory store and a fake LLM, repositories, renderers and route handlers.

The golden tests exercise the real stack and assert the invariants that matter:

- After confirming every unverified fact, the new score equals the previous honest ceiling exactly.
- No unconfirmed fact text, no `.NET` or `Next.js` claim and no `4+` years appear in the output when the evidence does not support them.
- Tailored resumes contain no "por confirmar" markers and no duplicated bullets.
- The union of role periods matches the expected months, and running the same analysis twice yields an identical fit report.

| Command | Data sent | Requirements |
|---|---|---|
| `npm run test:golden:synthetic` | Fictional candidate fixture + public job offer | Provider key |
| `npm run test:golden` | Synthetic run plus the opt-in real-CV test | Key, `GOLDEN_REAL_CV=1`, `GOLDEN_REAL_CV_PATH` |

Set `GOLDEN_REPORT_PATH` to dump a JSON report plus the generated resumes. Real-model runs take roughly 5–13 minutes, and free tiers may return `429`; retries with backoff are built in. The synthetic golden can be pointed at a free model via the two model variables above.

## Data and privacy

- Everything lives in `./data` — SQLite plus exported files — and is git-ignored.
- The delete-all button in the UI, or `DELETE /api/data`, wipes facts, offers, versions and exported files.
- Only the facts relevant to a step are sent to the configured provider; the offer text is sent for analysis and tailoring.
- The app is single-user with no accounts, telemetry or remote storage.

## Interface

The UI ships in Spanish and English, with Spanish as the source copy set; a language switch in the top navigation changes it at any time and the choice is remembered. While a resume is being tailored, the offer page shows a progress indicator (a determinate bar once the number of bullets to verify is known, an indeterminate one before that). It supports light and dark schemes, keyboard-first navigation with a skip link, visible focus styles and status stamps that always pair colour with a word. The design system — palette, type scale, components and named rules — is documented in [DESIGN.md](DESIGN.md); the product brief is in [PRODUCT.md](PRODUCT.md).

## Status and limitations

Verified in November 2026: the synthetic golden passed against real models through OpenRouter (including a free model in tool-call mode) and through an OpenAI-compatible endpoint. The invariants listed under [Testing](#testing) held.

Known limitations, stated plainly:

- The DOCX export has not been opened in Microsoft Word.
- PDF export has no automated assertion beyond producing a file; it drives Chromium via Playwright.
- Real-model runs are slow, and free endpoints are rate limited.
- The app is single-user, local-only, with no authentication or deployment story.
- Fit is measured against the requirements as extracted from the posting. It is not a prediction of hiring outcomes, and the project makes no "guaranteed interview" claim.

## Roadmap

Later work named in the approved design: interview preparation, an application tracker, skill-demand insight and a portfolio/GitHub audit. Multi-user support and auth are explicitly out of scope until the single-user assumptions change.

## Documentation

- [docs/superpowers/specs/2026-11-25-career-vault-design.md](docs/superpowers/specs/2026-11-25-career-vault-design.md) — approved design and decisions
- [docs/superpowers/plans/2026-11-25-career-vault-mvp.md](docs/superpowers/plans/2026-11-25-career-vault-mvp.md) — MVP implementation plan
- [DESIGN.md](DESIGN.md) — design system, tokens and motion rules
- [PRODUCT.md](PRODUCT.md) — product brief, principles and non-goals

## Contributing

Issues and focused pull requests are welcome. Before changing behaviour, note the constraints the project is built on: `src/domain` must stay free of framework, database and SDK imports; a non-confirmed fact must never reach a resume or the score; and new behaviour should come with a test. Run `npm test` and `npm run lint` before opening a pull request.

## License

No license has been published yet, so all rights are reserved. Add a license before redistributing the code or accepting external contributions.
