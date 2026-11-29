import type { Period } from './types';

const MONTHS = {
  en: ['Jan', 'Feb', 'Mar', 'Apr', 'May', 'Jun', 'Jul', 'Aug', 'Sep', 'Oct', 'Nov', 'Dec'],
  es: ['ene.', 'feb.', 'mar.', 'abr.', 'may.', 'jun.', 'jul.', 'ago.', 'sep.', 'oct.', 'nov.', 'dic.'],
};
const PRESENT = { en: 'Present', es: 'actualidad' };

/** 'YYYY-MM' period to a readable line: "Dec 2024 – Apr 2025" / "dic. 2024 – abr. 2025"; open end is Present / actualidad. Format the Health parser reads back. */
export function formatDateline(p: Period, lang: 'es' | 'en'): string {
  const one = (ym: string) => { const [y, m] = ym.split('-'); return `${MONTHS[lang][Number(m) - 1]} ${y}`; };
  return `${one(p.start)} – ${p.end ? one(p.end) : PRESENT[lang]}`;
}

const MON = '(?:jan|feb|mar|apr|may|jun|jul|aug|sep|sept|oct|nov|dec|ene|abr|ago|dic)[a-z]*\\.?';
const POINT = `(?:${MON}\\s+\\d{4}|\\d{4}-\\d{1,2}(?!\\d)|\\d{4})`;
const END = `(?:${POINT}|present|presente|actualidad|actual|current|hoy)`;
const SEP = '\\s*(?:--|[–—-])\\s*';
const RANGE = `[(\\[]\\s*${POINT}${SEP}${END}\\s*[)\\]]|${POINT}${SEP}${END}`;
const DATES = new RegExp(`${RANGE}|${MON}\\s+\\d{4}`, 'gi');
const PARTS = /\s+(?:--|[–—|·-])\s+|\s*\|\s*/;

/** Role title for display: removes date ranges ("Dec 2024 - Apr 2025", "2019-2024", "Present") that the model left in the text; the dates live in the dateline.
 *  A title without dates is returned untouched. The stored fact is never modified. */
export function cleanRoleTitle(title: string): string {
  const stripped = title.replace(DATES, '|');
  if (stripped === title) return title;
  return stripped.split(PARTS).map((s) => s.replace(/^[\s|·,–—-]+|[\s|·,–—-]+$/g, '')).filter(Boolean).join(' — ');
}
