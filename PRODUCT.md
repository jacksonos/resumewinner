# Product

<!-- impeccable:product-schema 1 -->

## Platform

web

## Users

The author first: a job seeker with a long, real work history who applies to individual offers and has to defend every line of the resume in an interview. Secondary, later: other job seekers in Spanish- and English-speaking markets. No multi-user, auth or distribution work is in scope until that changes explicitly.

## Product Purpose

Career Vault keeps a personal vault of career facts and uses it to produce a resume tailored to one job offer without inventing anything. Success: every application gets a resume that is honest line by line — nothing unconfirmed ever ships — and the fit score is a number the user can explain and reproduce.

## Positioning

Honesty is enforced by the architecture, not by prompting. Unconfirmed facts are excluded from scoring and output, every generated bullet cites the fact ids that support it, and a verifier rejects bullets that add claims, numbers or technologies absent from those facts. Gaps are surfaced as interview questions instead of being filled. A conventional "AI resume optimizer" cannot copy this without giving up the thing it sells.

## Operating Context

- Runs locally (Node 22) as a single-user Next.js app; SQLite and exports live in `./data`, git-ignored.
- The user's master CV is authored in markdown and imported into the vault; new facts land as `unverified`.
- The flow is one offer at a time: import master → confirm facts in a short interview → paste offer → fit report → tailor → export (md, docx, pdf).
- An LLM provider is required (OpenRouter by default, Anthropic as alternative). Free tiers are rate limited and real-model runs take 5–13 minutes; retries and a response cache absorb this.
- The user reads and writes in Spanish or English; the interface ships both.

## Capabilities and Constraints

- Fact model: `confirmed | unverified | gap`, with source and period. Only `confirmed` facts reach a resume or the score.
- Deterministic consistency checks in the domain layer: overlapping periods, total years as the union of periods, technology versions without evidence.
- Offer analysis: requirements extracted, each mapped to evidence as covered / partial / gap. Fit score is weighted coverage (must > nice) over confirmed facts; the honest ceiling is the score if all `unverified` facts were confirmed.
- Verification of generated bullets: deterministic check (fact ids exist and are confirmed; numbers in the bullet are a subset of numbers in its facts) plus an LLM entailment check; failure regenerates once, then drops the bullet.
- Export: markdown, docx, PDF, plus a version register (offer, date, facts used). Resumes are single column with standard headings and no tables or images.
- Scoring model (durable commitment): not 100% deterministic and not 100% LLM opinion. Deterministic in the technical layer, probabilistic and calibrated in the semantic layer, always auditable — determinism for what is verifiable, the LLM to interpret evidence, and fixed rules to turn both into a reproducible score. Validity, reliability, transparency and human oversight are treated as required attributes of the system (NIST AI RMF framing).
- Privacy: only the facts needed for a step are sent to the chosen provider; the user is told prompts go to that provider.
- Delete-all (UI button or `DELETE /api/data`) wipes facts, offers, versions and exported files.
- Non-goals: multi-user, auth, billing, invented "ATS scores", auto-applying, scraping job boards, guaranteed-win claims.

## Brand Commitments

- Name: Career Vault.
- Voice: plain, direct, honest about limits — it states what the tool does not know and what it cannot guarantee. Never markets a fabricated edge.
- Bilingual Spanish/English; Spanish is the source of truth for the copy key set.

## Evidence on Hand

- `docs/superpowers/specs/2026-11-25-career-vault-design.md` — approved design and decisions.
- `docs/superpowers/plans/2026-11-25-career-vault-mvp.md` — MVP plan.
- `tests/golden/fixtures/synthetic-intermediate-es.md` and `job-offer-fullstack-dotnet.txt` — fictional candidate and offer used for the end-to-end golden test.
- README status (Nov 2026): the synthetic golden passed against real models through OpenRouter and an OpenAI-compatible endpoint; score equals the honest ceiling, no unconfirmed markers, no duplicated bullets.
- Not verified: the docx has not been opened in Word; the PDF route has no automated test.
- No testimonials, customers, benchmarks or pricing exist; future work must not invent them.

## Product Principles

1. Confirmed or nothing: an unconfirmed claim never appears in a resume or counts toward a score.
2. Compute the verdict, interpret the evidence: the LLM reads and maps; fixed rules produce the score.
3. Gaps become questions, not filler.
4. The data stays on the machine; only the minimum needed for a step leaves it.
5. Every claim traces back to a fact id the user can inspect.

## Accessibility & Inclusion

- Keyboard-first navigation with a skip link and visible focus styles.
- Contrast is a stated constraint in the design tokens (e.g. track and bar colours chosen for ≥3:1 against their surfaces); light and dark schemes both supported.
- Every interface string exists in Spanish and English.
