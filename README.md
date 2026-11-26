# Career Vault

A local app that keeps a vault of your career facts and uses it to tailor a resume to each job offer, without inventing anything.

## Honesty rule

- Unconfirmed facts never appear in a resume. Only facts with status `confirmed` are used, and every generated bullet must cite the facts that support it and pass a verifier.
- Scores are deterministic. The model only extracts requirements and maps them to facts; the fit score and its honest ceiling are computed in code from those mappings.

## Setup

Node 22.

```
npm install
cp .env.example .env.local   # set ANTHROPIC_API_KEY
npm run dev
```

## Flow

import master (markdown) -> confirm facts in the interview -> paste an offer -> fit report -> tailor -> export (md, docx, pdf).

## Data and privacy

Everything lives in `./data` (SQLite and exports) and is git-ignored. The delete-all button in the app, or `DELETE /api/data`, wipes facts, offers and versions.

## Scripts

- `npm test`: unit and route tests (the golden test is skipped without `ANTHROPIC_API_KEY`; `SKIP_PDF=1` skips the browser-based PDF test).
- `npm run test:golden`: end-to-end check against the real model, using `../master-cv-repo/master-cv-es.md` and `tests/golden/fixtures/job-offer-fullstack-dotnet.txt`.

## Architecture

`domain` <- `application` <- `adapters` <- `app`:

- `src/domain`: pure rules (fit, periods, status, verifier).
- `src/application`: use cases and ports (`LlmPort`, `Store`).
- `src/adapters`: Anthropic client, response cache, SQLite (drizzle), md/docx/html/pdf renderers.
- `src/app`: Next.js pages and API routes; `src/composition.ts` wires the real stack.

## Status

- The golden test has NOT been run against the real model yet: no API key was available while building. The expected score range (55-80) and 44-45 months of experience are unverified numbers.
- The docx layout has not been visually checked in Word.
- The PDF route is not covered by an automated test.
