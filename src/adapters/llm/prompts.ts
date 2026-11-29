import type { Fact } from '../../domain/types';
/** Bump when the extraction prompt changes: it is part of the master-extraction cache key. */
export const PROMPT_VERSION = 2;

const GROUNDED = 'Use only the provided facts; never add numbers, technologies, years or claims that are not in them.';

export const prompts = {
  extractMaster:
    'Extract the candidate profile and every atomic fact (role, skill, project, education, certification, metric, achievement) from this master CV markdown. ' +
    'For each fact set `section` to the exact markdown heading the line came from. Copy text faithfully; do not invent or embellish anything. Keep "[VERIFICAR]" and "por confirmar" verbatim in the fact text. Also extract every item listed under a "Brechas" or gaps heading as a skill fact, with section = that heading. Periods are YYYY-MM, end null if current; when the CV states only years, use YYYY-MM with January for a start and December for an end. ' +
    'A role is a paid position only: the `text` of a role is just "Job title — Company": no city, no dates, no technology stack and no bullets (dates go in `period`; bullets are separate facts). ' +
    'Degrees, diplomas, universities, colleges, academic programs and lines such as "Graduated" or "Egresado" are always type education, never role. ' +
    'Skill granularity: create exactly one `skill` fact for each technology, tool or language NAMED in the text, using its canonical name (for example "TypeScript", "PostgreSQL"). ' +
    'Do not split one technology into variants or versions, do not duplicate a skill, do not create skills for concepts the text does not name, and never group different technologies into one fact. ' +
    'Keep skills in the order they first appear in the text.',
  extractOffer:
    'Extract the job title, company, the offer language (ISO code such as "es" or "en") and the requirements from this job offer. ' +
    'Each requirement is one atomic skill or condition, kind "must" if required and "nice" if desirable, with a few lowercase keywords. Do not invent requirements.',
  mapRequirements:
    `${GROUNDED} For each requirement decide coverage: "covered" if the facts fully show it, "partial" if they only show part of it, "gap" if they do not. ` +
    'List in factIds only ids of the provided facts that support it (empty for gap). Return one mapping per requirement.',
  writeBullets:
    `${GROUNDED} Write concise resume bullets tailored to the requirements, in the language given in "language". ` +
    'Every bullet must cite in factIds the ids of the provided facts it is based on (never empty), and set section (summary, experience or project) and parentId (the role or project fact id) when applicable. ' +
    'If "feedback" is present, fix each listed bullet according to its reasons.',
  entails:
    `${GROUNDED} Decide whether the bullet is fully supported by the provided facts. Set ok=false and list in unsupported every number, technology, year or claim in the bullet that the facts do not state.`,
};

/** Facts as mapRequirements sees them: no status, so the mapping cannot vary with confirmation. */
export const mappingFacts = (facts: Fact[]) =>
  facts.map((f) => ({ id: f.id, type: f.type, text: f.text, ...(f.period ? { period: f.period } : {}) }));
