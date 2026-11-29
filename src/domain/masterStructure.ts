import { cleanMarkers, normalize, strip } from './masterMarkers';

const EDU = /\b(universit\w*|universidad|college|bachelor\w*|licenciatura|ingenier[ií]a|maestr[ií]a|máster|master['’]?s|master of|master in|degree|graduat\w*|egresad[oa]s?|titulad[oa]s?|diplomado|bsc|msc)\b|\b[bm]\.s\./i;
const JOB = /\b(engineer|developer|analyst|intern|manager|consultant|designer|architect|programmer|technician|administrator|specialist|ingeniero|ingeniera|desarrollador\w*|analista|practicante|gerente|consultor\w*|dise[ñn]ador\w*)\b/i;

/** Conservative: education wording AND no job title in the same text. "Civil Engineer, Fibra Co" stays a role; "Civil Engineering, University" is education. */
export function isEducationLike(text: string): boolean {
  return EDU.test(text) && !JOB.test(text);
}

export interface MasterEntry { section: string; title: string; kind: 'role' | 'project'; line: number }

const HEADING = /^\s{0,3}(#{1,6})\s+(.*?)\s*#*\s*$/;
const BOLD = /^\s*(?:[-*+]\s+)?\*\*(.+?)\*\*/;
const kindOf = (section: string): MasterEntry['kind'] | undefined =>
  /experiencia|experience|trayectoria|employment|work history|historial|career/i.test(section) ? 'role' : /proyectos|projects|portafolio|portfolio/i.test(section) ? 'project' : undefined;

const words = (s: string): Set<string> => new Set(s.normalize('NFD').replace(/[̀-ͯ]/g, '').toLowerCase().match(/[a-z0-9]{3,}/g) ?? []);
const EDU_HEAD = /educat|educacion|formacion|estudios|academic|studies|schooling/;
const EXP_HEAD = /experienc|employment|work|trabajo/;
const plain = (s: string) => s.normalize('NFD').replace(/[̀-ͯ]/g, '').toLowerCase();

/**
 * Structural signal: does `text` (a role fact) live under an education heading of the master markdown?
 * Sections are split at every heading (any level) and carry their ancestor headings. The fact is placed in the section
 * holding the largest share of its words (>= 0.6, strictly ahead of the runner-up; ties and doubt mean no answer). The nearest
 * ancestor heading naming education (true) or experience/work (false) decides. Only ever used to demote.
 */
export function isUnderEducationHeading(markdown: string, text: string): boolean {
  const mine = words(cleanMarkers(text));
  if (!mine.size) return false;
  const secs: { chain: string[]; words: Set<string> }[] = [];
  const stack: { level: number; title: string }[] = [];
  let cur: { chain: string[]; words: Set<string> } = { chain: [], words: new Set() };
  secs.push(cur);
  for (const raw of markdown.split(/\r?\n/)) {
    const h = HEADING.exec(raw);
    if (h) {
      const level = h[1].length, title = strip(h[2]);
      while (stack.length && stack[stack.length - 1].level >= level) stack.pop();
      stack.push({ level, title });
      cur = { chain: stack.map((s) => s.title), words: words(title) };
      secs.push(cur);
    } else for (const w of words(raw)) cur.words.add(w);
  }
  const scored = secs.map((s) => ({ s, f: [...mine].filter((w) => s.words.has(w)).length / mine.size })).sort((a, b) => b.f - a.f);
  if (scored[0].f < 0.6 || (scored[1] && scored[1].f >= scored[0].f)) return false;
  for (const title of [...scored[0].s.chain].reverse().map(plain)) {
    if (EXP_HEAD.test(title)) return false;
    if (EDU_HEAD.test(title)) return true;
  }
  return false;
}

/** Deterministic read of the master markdown: the real roles and projects (headings level 3-4, or bold list items for projects). */
export function parseMasterStructure(markdown: string): { entries: MasterEntry[] } {
  const entries: MasterEntry[] = [];
  let section = '';
  markdown.split(/\r?\n/).forEach((raw, line) => {
    const h = HEADING.exec(raw);
    if (h) {
      const level = h[1].length, title = strip(h[2]);
      if (level <= 2) section = title;
      else if (level <= 4 && kindOf(section)) entries.push({ section, title, kind: kindOf(section)!, line });
      return;
    }
    const b = BOLD.exec(raw);
    if (b && kindOf(section) === 'project') entries.push({ section, title: strip(b[1]), kind: 'project', line });
  });
  return { entries };
}

/** The entry (same section, nearest above) that contains the line holding `text`; undefined when the text is not found. */
export function parentEntryOf(markdown: string, entries: MasterEntry[], text: string): MasterEntry | undefined {
  const t = normalize(cleanMarkers(text));
  if (!t) return undefined;
  let section = '';
  const lines = markdown.split(/\r?\n/);
  for (let i = 0; i < lines.length; i++) {
    const h = HEADING.exec(lines[i]);
    if (h) { if (h[1].length <= 2) section = strip(h[2]); continue; }
    const n = normalize(cleanMarkers(strip(lines[i])));
    if (n && (n.includes(t) || (n.split(' ').length >= 3 && t.includes(n)))) {
      return entries.filter((e) => e.section === section && e.line < i).pop();
    }
  }
  return undefined;
}
