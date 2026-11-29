import type { Entry, ResumeDoc } from '../resumeDoc';
import type { Finding, Rule, RuleSource } from './types';

const NACE_URL = 'https://www.unomaha.edu/career-services/career-resources/resume-rubric-nace-202389.pdf';
const NACE_LABEL = 'NACE Resume Rubric (copia Univ. de Nebraska Omaha, feb. 2024)';
const HARVARD_URL = 'https://careerservices.fas.harvard.edu/resources/create-a-strong-resume';
const HARVARD_LABEL = 'Harvard FAS Mignone Center: Create a strong resume';

const nace = (quote: string): RuleSource => ({ label: NACE_LABEL, url: NACE_URL, quote });
const harvard = (quote: string): RuleSource => ({ label: HARVARD_LABEL, url: HARVARD_URL, quote });

/** Sections whose entries are checked: experience and projects (es/en). Others are ignored. */
const isWork = (heading: string) => /experienc|proyect|project|trabajo|employment/i.test(heading);
const workSections = (doc: ResumeDoc) =>
  doc.sections.filter((s) => isWork(s.heading) && s.entries?.length).map((s) => ({ heading: s.heading, entries: s.entries as Entry[] }));

const finding = (ruleId: string, ref: Finding['ref'], params: Finding['params'] = {}, severity: Finding['severity'] = 'warn'): Finding =>
  ({ ruleId, severity, ref, params });

// R1. Location is not checked: `Entry` has no location field.
const entryComplete: Rule = {
  id: 'entry-complete',
  kind: 'sourced',
  source: nace('Places of work, location, titles, and dates are included for each position.'),
  run(doc) {
    const out: Finding[] = [];
    for (const { heading, entries } of workSections(doc)) {
      entries.forEach((e, i) => {
        const missing = (['title', 'org', 'dateline'] as const).filter((k) => !e[k]?.trim());
        for (const field of missing) out.push(finding('entry-complete', { section: heading, entry: i }, { field }));
      });
    }
    return out;
  },
};

const norm = (s: string) => s.normalize('NFD').replace(/[̀-ͯ]/g, '').toLowerCase();

// R2. HEURISTIC, not a verb detector: we have no dictionary, so we only flag openings known to be weak
// (short es/en list) or that are not an action at all (digit, pronoun, article). Ceiling: a weak opening
// outside the list, or a non-verb that is not a pronoun/article, passes; a legitimate verb in the list flags.
const WEAK_ONE = new Set(['responsible', 'responsable', 'encargado', 'encargada', 'duties', 'tasked', 'helped', 'ayude', 'participe',
  'i', 'my', 'we', 'yo', 'mi', 'mis', 'nosotros', 'the', 'a', 'an', 'el', 'la', 'los', 'las', 'un', 'una']);
const WEAK_TWO = new Set(['in charge', 'worked on', 'a cargo', 'encargado de', 'encargada de']);
const bulletActionVerb: Rule = {
  id: 'bullet-action-verb',
  kind: 'sourced',
  source: nace('formatted as bullets beginning with action verbs'),
  run(doc) {
    const out: Finding[] = [];
    for (const { heading, entries } of workSections(doc)) {
      entries.forEach((e, i) => e.bullets.forEach((b, j) => {
        const toks = norm(b).replace(/^[^\p{L}\p{N}]+/u, '').split(/[^\p{L}\p{N}]+/u).filter(Boolean);
        const first = toks[0] ?? '';
        const two = toks.slice(0, 2).join(' ');
        const opening = WEAK_TWO.has(two) ? two : WEAK_ONE.has(first) || /^\d/.test(first) ? first : null;
        if (opening) out.push(finding('bullet-action-verb', { section: heading, entry: i, bullet: j }, { opening }));
      }));
    }
    return out;
  },
};

/** Project decision, NOT from the source: below this share of bullets with a digit we emit an info. */
export const MIN_QUANTIFIED_RATIO = 0.3;
const quantifiedBullets: Rule = {
  id: 'quantified-bullets',
  kind: 'sourced',
  source: harvard('quantify and qualify'),
  run(doc) {
    const bullets = workSections(doc).flatMap((s) => s.entries.flatMap((e) => e.bullets));
    const withNumbers = bullets.filter((b) => /\d/.test(b)).length;
    const ratio = bullets.length ? withNumbers / bullets.length : 1;
    if (!bullets.length || ratio >= MIN_QUANTIFIED_RATIO) return [];
    return [finding('quantified-bullets', { section: '*' }, { ratio: Math.round(ratio * 100) / 100, total: bullets.length, withNumbers }, 'info')];
  },
};

export const RULES: Rule[] = [entryComplete, bulletActionVerb, quantifiedBullets];
