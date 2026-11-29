import type { ResumeDoc } from '../resumeDoc';
import type { HealthReport } from './types';
import { RULES } from './rules';

export { RULES };

/** Deterministic: same doc + same `now` = same report. `now` only resolves "present"/"actualidad". */
export function checkHealth(doc: ResumeDoc, now: Date = new Date()): HealthReport {
  return {
    findings: RULES.flatMap((r) => r.run(doc, now)),
    rulesChecked: RULES.map((r) => r.id),
    // Anything that needs a dictionary or judgment is declared, never faked.
    notChecked: [{ ruleId: 'spelling-grammar', reason: 'needs-dictionary-or-llm' }],
  };
}
