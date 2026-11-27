# Career Vault — design (approved 2026-11-25)

## Context / intent
The author manually built a "winner resume" for a target job offer: a master CV + a chosen job offer → tailored, ATS-safe resume, with honest gap handling (no "4+ years" when the real number was 3y9m, no Java 25, no Next.js claim without a repo). This project turns that workflow into a **local-first web app, for the author first**, then maybe others.
Secondary win: a real Next.js project, closing the biggest gap in the target offer (list it on the CV only once it works and is pushed).

## Idea analysis → decisions
| Problem in the original idea | Decision |
|---|---|
| Upload comes first, but the all-life profile is the core | **Vault is the core**; resume upload is just an import path |
| One 1–100 score without a target is arbitrary | **Two scores:** Resume Health (offer-independent, later) and Offer Fit (per offer) |
| "Reach 100%" invites fabrication | Offer Fit shows an **honest ceiling** and the *real actions* that raise it |
| "Fill gaps" vs "report gaps" conflict | Gaps are never filled; they become **interview questions** |
| LLM scores are not repeatable | Score = deterministic coverage math; LLM only maps requirement → fact (temp 0, cached by hash) |
| "Guaranteed to win" | Promise only honest fit vs stated requirements |
| Privacy | Local SQLite file, API key in env, send only needed facts, delete-all |

## Goals
- Vault of structured facts, each `confirmed | unverified | gap`, with source and period.
- AI interviewer that confirms facts and asks for real numbers.
- Paste an offer → requirements → fit report (requirement × evidence, covered/partial/gap).
- Tailored resume generated **only from confirmed facts**; every bullet cites fact ids.
- Verifier pass rejects any bullet that adds a claim, number or tech not in its facts.
- Export docx/md/PDF + version register (offer, date, facts used).

## Non-goals
Multi-user, auth, billing, fake "ATS scores", auto-applying, scraping job boards, "winner guaranteed" claims.

## Anti-goals
- An unconfirmed claim ever appears in a resume.
- Score changes between runs on identical input.
- Resume/vault data leaves the machine other than the minimum sent to the LLM.

## Approaches considered
A. Skills + markdown only (cheap, not a web app) · **B. Next.js local-first (chosen by the author)** · C. Next.js + .NET 8 API (double the work; later migration, AI logic stays in a separate module so the backend can be swapped).

## Design (builder's calls unless marked)
- Stack: Next.js (App Router, TypeScript), SQLite + Drizzle, Anthropic API (cheap model for extraction, stronger for tailoring), `docx` npm for docx, headless-browser print for PDF.
- Layering (hexagonal): `domain` ← `application` ← `adapters` ← `app/` (UI + route handlers). Domain has no framework imports.
- Data: facts, offers(+requirements), fit_reports, resume_versions.
- Fit score: weighted coverage (must > nice) by confirmed facts; ceiling = score if all `unverified` were confirmed.
- Deterministic consistency checks: overlapping dates, total years as union of periods, tech-version without evidence.
- Verifier: (1) deterministic — fact ids exist and are `confirmed`, numbers in bullet ⊆ numbers in facts; (2) LLM entailment. Failure → regenerate once, then drop.
- Resume language follows the offer; single column, standard headings, no tables/images.
- Repo: `career-vault`; seed vault from the user's master CV markdown.

## Milestones
M0 scaffold + schema · M1 import master → vault UI · M2 interviewer · M3 offer + fit report · M4 tailor + verifier · M5 export + register.
Later: Resume Health score, interview prep, application tracker, skill-demand insight, GitHub/portfolio audit.

## Verification (golden tests)
- Import `master-cv-es.md` + job offer → fit near the manual ~73%; resume has no "4+", no Java 25, Next.js not claimed unless confirmed.
- Unsupported bullet → verifier rejects it.
- Date-union over the real CV's history ≈ 3y8m–3y9m.
- Same input twice → identical Offer Fit score.
- Delete-all empties DB and exports.
