import type { ResumeDoc } from '../resumeDoc';

export type Severity = 'warn' | 'info';
export interface RuleSource { label: string; url: string; quote: string }
export interface Finding {
  ruleId: string;
  severity: Severity;
  ref: { section: string; entry?: number; bullet?: number };
  /** No prose: the UI translates `ruleId` + `params`. */
  params: Record<string, string | number>;
}
export interface Rule {
  id: string;
  kind: 'sourced' | 'convention';
  source: RuleSource | null;
  run(doc: ResumeDoc, now: Date): Finding[];
}
export interface HealthReport {
  findings: Finding[];
  rulesChecked: string[];
  notChecked: { ruleId: string; reason: string }[];
}
