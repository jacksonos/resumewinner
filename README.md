<div align="center">

# Career Vault

**Your career facts, confirmed once. A resume for each offer — honest line by line.**

Unconfirmed facts never reach a resume, and every generated bullet cites the evidence that supports it.

[![Next.js](https://img.shields.io/badge/Next.js-16-000000?logo=nextdotjs&logoColor=white)](https://nextjs.org)
[![TypeScript](https://img.shields.io/badge/TypeScript-5-3178C6?logo=typescript&logoColor=white)](https://www.typescriptlang.org/)
[![Tests](https://img.shields.io/badge/tests-276%20passing-176B47)](#testing)
[![Node](https://img.shields.io/badge/Node-22%2B-5FA04E?logo=nodedotjs&logoColor=white)](https://nodejs.org/)
[![Data](https://img.shields.io/badge/data-local%20SQLite-003B57?logo=sqlite&logoColor=white)](#data-and-privacy)

[Quick start](#quick-start) · [How it works](#how-it-works) · [Architecture](#architecture) · [API](#http-api) · [Testing](#testing) · [Status](#status-and-limitations)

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

**Prerequisites:** Node.js 22 or newer, npm, and an API key for Anthropic, OpenRouter, Groq, OpenAI or any OpenAI-compatible endpoint.

```bash
git clone https://github.com/jacksonos/resumewinner.git career-vault
cd career-vault

npm install
cp .env.example .env        # then set a provider key, see Providers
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

## Configuration

### Providers

Anthropic is native. Every other provider goes through **one OpenAI-compatible adapter** with a preset per provider (OpenRouter, Groq, OpenAI, or any custom endpoint such as LiteLLM or a local server); no extra dependency is involved. `LLM_PROVIDER=anthropic|openrouter|groq|openai|custom` chooses explicitly. Without it the provider is detected from the keys that are set: a single known key picks that provider, and OpenRouter plus Anthropic together still means OpenRouter. Several other keys at once is an error (`503 LLM_PROVIDER_AMBIGUOUS`) rather than a silent pick.

| Provider | Variables | Models |
|---|---|---|
| `anthropic` | `ANTHROPIC_API_KEY` | Built in (`claude-haiku-5-5` for extraction, `claude-sonnet-5-5` for reasoning) |
| `openrouter` | `OPENROUTER_API_KEY`, optional `OPENROUTER_BASE_URL` (default `https://openrouter.ai/api/v1`) | `OPENROUTER_MODEL_EXTRACT` (default `anthropic/claude-haiku-4.5`), `OPENROUTER_MODEL_REASON` (default `anthropic/claude-sonnet-4.5`) |
| `groq` | `GROQ_API_KEY` (base `https://api.groq.com/openai/v1`) | `GROQ_MODEL_EXTRACT`, `GROQ_MODEL_REASON`: **no default** |
| `openai` | `OPENAI_API_KEY` (base `https://api.openai.com/v1`) | `OPENAI_MODEL_EXTRACT`, `OPENAI_MODEL_REASON`: **no default** |
| `custom` | `LLM_BASE_URL`, optional `LLM_API_KEY` (LiteLLM, Ollama, a local shim) | `LLM_MODEL_EXTRACT`, `LLM_MODEL_REASON`: required |

Common variables:

| Variable | Default | Purpose |
|---|---|---|
| `LLM_PROVIDER` | auto-detect | `anthropic`, `openrouter`, `groq`, `openai` or `custom` |
| `LLM_TEMPERATURE` | `0` | A number from 0 to 2 (Anthropic caps it at 1). Invalid values give `503 LLM_TEMPERATURE_INVALID` |
| `LLM_STRUCTURED` | `tools` | Structured output via forced tool call (`tools`) or `response_format` (`json_schema`). `OPENROUTER_STRUCTURED` still works as an alias |
| `LLM_REASONING_EFFORT` | not sent | `low`, `medium` or `high`, sent only when set because not every model accepts it. `OPENROUTER_REASONING_EFFORT` still works as an alias |
| `LLM_MAX_RETRIES` | `3` | Retries after the first attempt for `429`, `502`, `503` and network errors, a whole number from 0 to 10 (0 = never retry; invalid gives `503 LLM_RETRIES_INVALID`). Backoff doubles from 1 s up to 60 s per attempt, and a `Retry-After` header is always honoured (sanity cap 5 min). Applies to the OpenAI-compatible adapter; Anthropic uses its SDK's own retries |

Model ids change often. For Groq and OpenAI we ship no default because we cannot keep one verified: if the key is set and a model variable is missing, the API answers `503 LLM_MODEL_MISSING` naming the variable. Check the current ids in [Groq's model list](https://console.groq.com/docs/models), [OpenAI's](https://platform.openai.com/docs/models) or [openrouter.ai/models](https://openrouter.ai/models).

Groq example `.env` (no keys here; fill in your own):

```bash
LLM_PROVIDER=groq
GROQ_API_KEY=
GROQ_MODEL_EXTRACT=   # verify the id in Groq's model list
GROQ_MODEL_REASON=    # verify the id in Groq's model list
LLM_TEMPERATURE=0
```

*Observation, November 2026 (a one-off, not a guarantee):* on Groq's free plan we saw a limit of 8000 tokens per minute. With `qwen/qwen3.8-27b` the output of one extraction exceeded the per-minute output limit, while `openai/gpt-oss-120b` worked (about 9 s per extraction). To run the variance meter there, use `GOLDEN_VARIANCE_PAUSE_MS=30000` and `LLM_MAX_RETRIES=6`. Plans and limits change; check your own.

The default `tools` mode forces a tool call without `response_format`, which is what Groq supports (its documentation does not allow combining tools with Structured Outputs in one request), so leave `LLM_STRUCTURED` unset for Groq. Some free OpenRouter models do not list `response_format` either; `tools` suits those too.

**Master CV cache.** The extraction of your master CV is cached in SQLite under a hash of the markdown plus the provider, the extraction model and a prompt version (`PROMPT_VERSION` in `src/adapters/llm/prompts.ts`). The same master with the same configuration always gives the same vault; to force a new extraction, change the model or delete the data. Status you set by hand is never part of the key.

**Privacy:** prompts contain CV facts and offer text and are sent to the provider you choose. Review its data and logging policy before importing real data. Free endpoints may log or train on prompts; check your provider privacy settings first.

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
| `src/adapters` | Anthropic client, one OpenAI-compatible client with provider presets, response cache, SQLite via Drizzle, markdown/DOCX/HTML/PDF renderers. |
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
| `POST` | `/api/offers` | Analyze an offer (`{ raw }`) → `{ offerId, fit }` |
| `GET` | `/api/offers/:id` | Offer, requirements and fit report |
| `POST` | `/api/offers/:id/tailor` | Start tailoring → `202 { jobId }` |
| `GET` | `/api/tailor-jobs/:jobId` | Poll progress and result of a tailoring job |
| `GET` | `/api/versions` | Resume version register |
| `GET` | `/api/versions/:id/export?format=md\|docx\|pdf` | Download a rendered resume |
| `DELETE` | `/api/data` | Wipe facts, offers, versions and exports |

Tailoring runs as a background job because verification makes one model call per bullet and a full run can take minutes. Errors are JSON with a stable code: `400 EMPTY_OFFER` / `NO_REQUIREMENTS`, `404 FACT_NOT_FOUND` / `OFFER_NOT_FOUND` / `VERSION_NOT_FOUND`, `503 LLM_NOT_CONFIGURED`.

## Testing

```bash
npm test                    # unit + route tests, no network
SKIP_PDF=1 npm test         # skip the browser-based PDF test
npm run test:golden         # end-to-end against the real model (needs a key)
npm run test:golden:variance # opt-in: how much does extraction vary between identical runs
```

The default suite contains **279 tests in 32 files**. Locally, 276 pass and the three real-model golden tests are skipped without a provider key. It covers the domain rules, use cases with an in-memory store and a fake LLM, repositories, renderers and route handlers.

The golden tests exercise the real stack and assert the invariants that matter:

- After confirming every unverified fact, the new score equals the previous honest ceiling exactly.
- No unconfirmed fact text, no `.NET` or `Next.js` claim and no `4+` years appear in the output when the evidence does not support them.
- Tailored resumes contain no "por confirmar" markers and no duplicated bullets.
- The union of role periods matches the expected months, and running the same analysis twice yields an identical fit report.

| Command | Data sent | Requirements |
|---|---|---|
| `npm run test:golden:synthetic` | Fictional candidate fixture + public job offer | Provider key |
| `npm run test:golden` | Synthetic run plus the opt-in real-CV test | Key, `GOLDEN_REAL_CV=1`, `GOLDEN_REAL_CV_PATH` |
| `npm run test:golden:variance` | Only the fictional candidate fixture | Provider configured |

The variance meter imports the synthetic fixture `GOLDEN_VARIANCE_RUNS` times (default 5) with no cache and a fresh in-memory vault each time, then prints per-run counts by type, min, max, spread and median, and whether the set of fact texts is identical across runs (mean Jaccard). It asserts no threshold; `GOLDEN_REPORT_PATH` dumps the numbers as JSON. `GOLDEN_VARIANCE_PAUSE_MS` (default 0) waits between runs for rate-limited plans. A run that fails is recorded with its `LLM_*` code only and the meter carries on; statistics use the successful runs, the table and JSON are rewritten after every run (so a failure never loses progress), and the test fails only when no run succeeded. It is skipped unless it is run through that npm script or `GOLDEN_VARIANCE=1` is set, and it never sends personal data.

Set `GOLDEN_REPORT_PATH` to dump a JSON report plus the generated resumes. Real-model runs take roughly 5–13 minutes, and free tiers may return `429`; retries with backoff are built in. The synthetic golden can be pointed at a free model via the two model variables above.

## Data and privacy

- Everything lives in `./data` — SQLite plus exported files — and is git-ignored.
- The delete-all button in the UI, or `DELETE /api/data`, wipes facts, offers, versions and exported files.
- Only the facts relevant to a step are sent to the configured provider; the offer text is sent for analysis and tailoring.
- The app is single-user with no accounts, telemetry or remote storage.

## Interface

The UI ships in Spanish and English, with Spanish as the source copy set. It supports light and dark schemes, keyboard-first navigation with a skip link, visible focus styles and status stamps that always pair colour with a word. The design system — palette, type scale, components and named rules — is documented in [DESIGN.md](DESIGN.md); the product brief is in [PRODUCT.md](PRODUCT.md).

## Status and limitations

Verified in November 2026: the synthetic golden passed against real models through OpenRouter (including a free model in tool-call mode) and through an OpenAI-compatible endpoint. The invariants listed under [Testing](#testing) held.

Known limitations, stated plainly:

- The DOCX export has not been opened in Microsoft Word.
- PDF export has no automated assertion beyond producing a file; it drives Chromium via Playwright.
- Real-model runs are slow, and free endpoints are rate limited.
- The app is single-user, local-only, with no authentication or deployment story.
- Fit is measured against the requirements as extracted from the posting. It is not a prediction of hiring outcomes, and the project makes no "guaranteed interview" claim.

## Roadmap

Later work named in the approved design: an offer-independent Resume Health score, interview preparation, an application tracker, skill-demand insight and a portfolio/GitHub audit. Multi-user support and auth are explicitly out of scope until the single-user assumptions change.

## Documentation

- [docs/superpowers/specs/2026-11-25-career-vault-design.md](docs/superpowers/specs/2026-11-25-career-vault-design.md) — approved design and decisions
- [docs/superpowers/plans/2026-11-25-career-vault-mvp.md](docs/superpowers/plans/2026-11-25-career-vault-mvp.md) — MVP implementation plan
- [DESIGN.md](DESIGN.md) — design system, tokens and motion rules
- [PRODUCT.md](PRODUCT.md) — product brief, principles and non-goals

## Contributing

Issues and focused pull requests are welcome. Before changing behaviour, note the constraints the project is built on: `src/domain` must stay free of framework, database and SDK imports; a non-confirmed fact must never reach a resume or the score; and new behaviour should come with a test. Run `npm test` and `npm run lint` before opening a pull request.

## License

No license has been published yet, so all rights are reserved. Add a license before redistributing the code or accepting external contributions.
