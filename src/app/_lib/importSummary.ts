import type { FactSummary } from '@/domain/factSummary';
import type { FactType } from '@/domain/types';
import { translate, translatePlural, type Lang, type PluralBase } from './i18n';

const ORDER: FactType[] = ['role', 'project', 'skill', 'education', 'certification', 'achievement', 'metric'];

/** "12 facts in the vault: 3 roles, 2 projects, 7 skills. 4 to review." Pure; every word comes from the dictionaries. */
export function importSummaryText(lang: Lang, s: FactSummary): string {
  const parts = ORDER.filter((t) => s.byType[t]).map((t) => translatePlural(lang, `vault.summary.type.${t}` as PluralBase, s.byType[t]!));
  const head = translatePlural(lang, 'vault.summary.facts', s.total);
  const review = s.toReview > 0 ? translatePlural(lang, 'vault.summary.toReview', s.toReview) : translate(lang, 'vault.summary.allConfirmed');
  return `${head}${parts.length ? `: ${parts.join(', ')}` : ''}. ${review}.`;
}
