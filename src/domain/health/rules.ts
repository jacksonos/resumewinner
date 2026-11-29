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

export const RULES: Rule[] = [entryComplete];
