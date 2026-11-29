import type { Finding } from '@/domain/health/types';
import { translate, translatePlural, type Key, type Lang } from './i18n';

const fill = (s: string, vars: Record<string, string | number>) => s.replace(/\{(\w+)\}/g, (m, k: string) => (k in vars ? String(vars[k]) : m));

/** Finding (ruleId + params, no prose) to the sentence in `lang`. Pure. */
export function findingText(lang: Lang, f: Finding): string {
  const p = f.params;
  switch (f.ruleId) {
    case 'entry-complete':
      return translate(lang, `health.msg.entry-complete.${p.field}` as Key);
    case 'bullet-action-verb':
      return translate(lang, 'health.msg.bullet-action-verb', { opening: p.opening ?? '' });
    case 'quantified-bullets':
      return fill(translatePlural(lang, 'health.msg.quantified-bullets', Number(p.total)), { withNumbers: p.withNumbers ?? 0, pct: Math.round(Number(p.ratio) * 100) });
    case 'reverse-chronological':
      return p.problem === 'gap'
        ? translatePlural(lang, 'health.msg.reverse-chronological.gap', Number(p.months))
        : translate(lang, `health.msg.reverse-chronological.${p.problem}` as Key, { dateline: p.dateline ?? '' });
    case 'contact-parseable':
      return translate(lang, `health.msg.contact-parseable.${p.missing}` as Key);
    default:
      return f.ruleId;
  }
}

/** Where a finding points: "Experiencia · #2 · #1" (1-based entry and bullet). Language-neutral. */
export function findingWhere(f: Finding): string {
  const { section, entry, bullet } = f.ref;
  return [section === '*' || section === 'contactLine' ? '' : section, entry === undefined ? '' : `#${entry + 1}`, bullet === undefined ? '' : `#${bullet + 1}`]
    .filter(Boolean).join(' · ');
}

export const ruleNameKey = (id: string) => `health.rule.${id}` as Key;
