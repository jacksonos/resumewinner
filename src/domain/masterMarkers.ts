export interface MarkedLine { section: string; text: string }

const MARKER = /\[VERIFICAR\]|por confirmar/gi;
const STOP = new Set(['de', 'la', 'el', 'los', 'las', 'del', 'al', 'un', 'una', 'y', 'a', 'en', 'con', 'por', 'para', 'ni', 'no', 'he', 'tengo',
  'trabajado', 'usado', 'nivel', 'basico', 'algunos', 'algunas', 'experiencia', 'the', 'of', 'and', 'with', 'in', 'to', 'experience', 'years', 'anos', 'curso', 'online']);

export const strip = (s: string) => s.replace(/[*_`]/g, '').replace(/\s+/g, ' ').trim();

/** Deterministic read of the master markdown: gap-section items and lines flagged as unconfirmed. */
export function parseMasterMarkers(markdown: string): { gapItems: MarkedLine[]; flagged: MarkedLine[] } {
  const gapItems: MarkedLine[] = [];
  const flagged: MarkedLine[] = [];
  let section = '';
  for (const raw of markdown.split(/\r?\n/)) {
    const h = /^\s{0,3}#{1,6}\s+(.*?)\s*#*\s*$/.exec(raw);
    if (h) { section = strip(h[1]); continue; }
    const item = /^\s*(?:[-*+]|\d+[.)])\s+(.*)$/.exec(raw);
    const row = /^\s*\|(.*?)\|?\s*$/.exec(raw);
    if (/brechas|gaps/i.test(section) && (item || (row && !/^[\s|:-]+$/.test(raw)))) {
      const text = strip(item ? item[1] : row![1].replace(/\s*\|\s*/g, ' | '));
      if (text) gapItems.push({ section, text });
    }
    if (new RegExp(MARKER.source, 'i').test(raw)) {
      const text = strip((item ? item[1] : raw).replace(MARKER, '').replace(/\(\s*\)/g, ''));
      if (text) flagged.push({ section, text });
    }
  }
  return { gapItems, flagged };
}

const tokens = (s: string): string[] =>
  s.toLowerCase().normalize('NFD').replace(/[̀-ͯ]/g, '').replace(/\[verificar\]|por confirmar/g, ' ')
    .replace(/[^a-z0-9]+/g, ' ').split(' ').filter((t) => t && !STOP.has(t));

/** True when the texts plausibly name the same claim. Over-matching is intended (it only demotes). */
export function overlapsFlagged(factText: string, flaggedText: string): boolean {
  const a = tokens(factText), b = tokens(flaggedText);
  if (!a.length || !b.length) return false;
  const [x, y] = [a.join(' '), b.join(' ')];
  if (x.includes(y) || y.includes(x)) return true;
  const sa = new Set(a), sb = new Set(b);
  const common = [...sa].filter((t) => sb.has(t)).length;
  return common / Math.min(sa.size, sb.size) >= 0.5;
}

/** Removes [VERIFICAR] / "por confirmar" (with their brackets) and the punctuation they leave dangling. */
export function cleanMarkers(text: string): string {
  return text
    .replace(/[([]\s*(?:\[VERIFICAR\]|por confirmar)\s*[)\]]/gi, '')
    .replace(MARKER, '')
    .replace(/\(\s*\)|\[\s*\]/g, '')
    .replace(/\s+/g, ' ')
    .replace(/\s+([,.;:])/g, '$1')
    .replace(/[,;:]+(?=\s*[.;]|\s*$)/g, '')
    .replace(/^[\s,;:]+/, '')
    .trim();
}

/** Accent/case/punctuation-insensitive form for equality and containment checks. */
export const normalize = (s: string): string =>
  s.toLowerCase().normalize('NFD').replace(/[̀-ͯ]/g, '').replace(/[^a-z0-9]+/g, ' ').trim();
