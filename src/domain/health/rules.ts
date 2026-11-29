import type { Entry, ResumeDoc } from '../resumeDoc';
import type { Finding, Rule, RuleSource } from './types';

const NACE_URL = 'https://www.unomaha.edu/career-services/career-resources/resume-rubric-nace-202389.pdf';
const NACE_LABEL = 'NACE Resume Rubric (University of Nebraska Omaha copy, Feb 2024)';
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

// R1. Experience section only (the quote is about positions). Location is not checked: `Entry` has no location field.
// Organization is a HEURISTIC: `Entry` does not separate it and generated CVs put it inside `title`, so it counts
// as present if `org` is filled or the title holds a typical separator. Ceiling: a title with a separator but no
// organization passes; an organization written without any separator is flagged.
const ORG_SEPARATOR = / [—–|@·-] |, /;
const isExperience = (heading: string) => /experienc|trabajo|employment/i.test(heading);
const entryComplete: Rule = {
  id: 'entry-complete',
  kind: 'sourced',
  source: nace('Places of work, location, titles, and dates are included for each position.'),
  run(doc) {
    const out: Finding[] = [];
    for (const { heading, entries } of workSections(doc).filter((s) => isExperience(s.heading))) {
      entries.forEach((e, i) => {
        const hasOrg = !!e.org?.trim() || ORG_SEPARATOR.test(e.title);
        const missing = (['title', 'org', 'dateline'] as const).filter((k) => (k === 'org' ? !hasOrg : !e[k]?.trim()));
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
// Known limit in Spanish: the list is English-centred, so nominalizations ("Construcción de…", "Reducción de…")
// pass although they do not open with an action verb, while "Responsable de…" is flagged.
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

/** Project decision, NOT from the source: a gap longer than this many empty months between entries gets an info. */
export const MAX_GAP_MONTHS = 6;

const MONTHS: Record<string, number> = { ene: 1, jan: 1, feb: 2, mar: 3, abr: 4, apr: 4, may: 5, jun: 6, jul: 7, ago: 8, aug: 8, sep: 9, set: 9, oct: 10, nov: 11, dic: 12, dec: 12 };
const PRESENT = /^(actualidad|actual|presente|present|current|hoy|now)$/;

/** Month index (year*12+month-1) of one side of a dateline, or null. A bare year is Jan when starting, Dec when ending. */
function point(raw: string, side: 'start' | 'end', now: Date): number | null {
  const s = norm(raw).trim().replace(/\.$/, '');
  if (PRESENT.test(s)) return side === 'end' ? now.getUTCFullYear() * 12 + now.getUTCMonth() : null;
  let m = /^(\d{4})-(\d{2})$/.exec(s);
  if (m && +m[2]! >= 1 && +m[2]! <= 12) return +m[1]! * 12 + +m[2]! - 1;
  m = /^([a-z]+)\.?\s+(\d{4})$/.exec(s);
  if (m && MONTHS[m[1]!.slice(0, 3)]) return +m[2]! * 12 + MONTHS[m[1]!.slice(0, 3)]! - 1;
  m = /^(\d{4})$/.exec(s);
  if (m) return +m[1]! * 12 + (side === 'start' ? 0 : 11);
  return null;
}

function parseDateline(d: string, now: Date): { start: number; end: number } | null {
  const parts = d.split(/\s+[–—-]\s+|\s*[–—]\s*|(?<=\d{4})-(?=\d{4})/);
  if (parts.length !== 2) return null;
  const start = point(parts[0]!, 'start', now), end = point(parts[1]!, 'end', now);
  return start === null || end === null || start > end ? null : { start, end };
}

const reverseChronological: Rule = {
  id: 'reverse-chronological',
  kind: 'sourced',
  source: harvard('reverse chronological order (most recent first)'),
  run(doc, now) {
    const out: Finding[] = [];
    for (const { heading, entries } of workSections(doc)) {
      let prev: { start: number; end: number } | null = null;
      entries.forEach((e, i) => {
        const raw = e.dateline?.trim();
        const cur = raw ? parseDateline(raw, now) : null;
        if (raw && !cur) out.push(finding('reverse-chronological', { section: heading, entry: i }, { problem: 'unparseable', dateline: raw }, 'info'));
        if (cur && prev) {
          if (cur.start > prev.start) out.push(finding('reverse-chronological', { section: heading, entry: i }, { problem: 'out-of-order' }));
          const months = prev.start - cur.end - 1;
          if (months > MAX_GAP_MONTHS) out.push(finding('reverse-chronological', { section: heading, entry: i }, { problem: 'gap', months }, 'info'));
        }
        if (cur) prev = cur; // an unparseable entry does not break the comparison chain
      });
    }
    return out;
  },
};

// R6. Convention (no external source): a parser/ATS must be able to find an email and a phone in the contact line.
const contactParseable: Rule = {
  id: 'contact-parseable',
  kind: 'convention',
  source: null,
  run(doc) {
    if (!doc.contactLine.trim()) return [finding('contact-parseable', { section: 'contactLine' }, { missing: 'all' })]; // one finding, not two
    const out: Finding[] = [];
    if (!/[^\s@|,;]+@[^\s@|,;]+\.[^\s@|,;]+/.test(doc.contactLine)) out.push(finding('contact-parseable', { section: 'contactLine' }, { missing: 'email' }));
    const phone = doc.contactLine.match(/\+?\d[\d\s().-]{6,}\d/g)?.some((p) => { const n = p.replace(/\D/g, '').length; return n >= 8 && n <= 15; });
    if (!phone) out.push(finding('contact-parseable', { section: 'contactLine' }, { missing: 'phone' }));
    return out;
  },
};

export const RULES: Rule[] = [entryComplete, bulletActionVerb, quantifiedBullets, reverseChronological, contactParseable];
