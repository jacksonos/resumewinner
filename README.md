# Career Vault

A local app that keeps a vault of your career facts and uses it to tailor a resume to each job offer, without inventing anything.

## Honesty rule

- Unconfirmed facts never appear in a resume. Only facts with status `confirmed` are used, and every generated bullet must cite the facts that support it and pass a verifier.
- Scores are deterministic. The model only extracts requirements and maps them to facts; the fit score and its honest ceiling are computed in code from those mappings.

## Setup

Node 22.

```
npm install
cp .env.example .env.local   # set OPENROUTER_API_KEY or ANTHROPIC_API_KEY
npm run dev
```

### LLM provider

- OpenRouter: set `OPENROUTER_API_KEY`. It is used automatically when it is the only key set; `LLM_PROVIDER=openrouter|anthropic` forces one.
- Endpoint: `OPENROUTER_BASE_URL` points the same client at any OpenAI-compatible chat completions API (LiteLLM, a local proxy); default `https://openrouter.ai/api/v1`.
- Models: `OPENROUTER_MODEL_EXTRACT` (extraction, default `anthropic/claude-haiku-4.5`) and `OPENROUTER_MODEL_REASON` (mapping, bullets, verification, default `anthropic/claude-sonnet-4.5`). Slugs change over time: verify them on openrouter.ai/models.
- Privacy: OpenRouter forwards your prompts (your CV facts and the offers) to the model provider you choose. Check the data and logging policy in your OpenRouter settings and on the model's page before importing real data.

### Using a free model (example: nvidia/nemotron-3-ultra-550b-a55b:free)

- Set `OPENROUTER_MODEL_EXTRACT` and `OPENROUTER_MODEL_REASON` to the slug. Structured output uses a forced tool call by default (`OPENROUTER_STRUCTURED=tools`), because this model does not list `response_format` among its supported parameters. `OPENROUTER_REASONING_EFFORT=low|medium|high` is optional.
- The free tier is rate limited. Calls are retried up to 3 times with backoff on 429/502/503, so tailoring (one verification call per bullet) can be slow.
- The data policy for this free endpoint was not stated on its page, so prompts may be logged or used by the provider. Check your OpenRouter privacy settings before using real CV data.

## Flow

import master (markdown) -> confirm facts in the interview -> paste an offer -> fit report -> tailor -> export (md, docx, pdf).

## Data and privacy

Everything lives in `./data` (SQLite and exports) and is git-ignored. The delete-all button in the app, or `DELETE /api/data`, wipes facts, offers and versions.

## Scripts

- `npm test`: unit and route tests (the golden test is skipped without `ANTHROPIC_API_KEY` or `OPENROUTER_API_KEY`; `SKIP_PDF=1` skips the browser-based PDF test).
- Real-CV golden needs `GOLDEN_REAL_CV=1`; it sends your real CV to the configured model provider.
- `npm run test:golden:synthetic`: golden test with a fictional candidate (`tests/golden/fixtures/synthetic-intermediate-es.md`); needs only the key, no personal data is sent. Set `GOLDEN_REPORT_PATH` to dump a JSON report and the tailored resumes.
- `npm run test:golden`: end-to-end check against the real model, using `../master-cv-repo/master-cv-es.md` and `tests/golden/fixtures/job-offer-fullstack-dotnet.txt`.

## Architecture

`domain` <- `application` <- `adapters` <- `app`:

- `src/domain`: pure rules (fit, periods, status, verifier).
- `src/application`: use cases and ports (`LlmPort`, `Store`).
- `src/adapters`: Anthropic and OpenRouter clients, response cache, SQLite (drizzle), md/docx/html/pdf renderers.
- `src/app`: Next.js pages and API routes; `src/composition.ts` wires the real stack.

## Status

- The golden test has NOT been run against the real model yet: no API key was available while building. The expected score range (55-80) and 44-45 months of experience are unverified numbers.
- The OpenRouter path has not been exercised against the real service (no key here); it is covered only by tests with an injected `fetch`. Strict `json_schema` support varies by model on OpenRouter.
- The nvidia/nemotron-3-ultra-550b-a55b:free model and the tool-call path have not been exercised against the real service by the build; the request shape follows the model's published supported parameters.
- The docx layout has not been visually checked in Word.
- The PDF route is not covered by an automated test.
