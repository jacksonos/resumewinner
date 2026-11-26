import type { ResumeDoc } from '../../domain/resumeDoc';

export function toMarkdown(d: ResumeDoc): string {
  const out = [`# ${d.name}`, d.headline, d.contactLine];
  for (const s of d.sections) {
    out.push(`## ${s.heading}`);
    if (s.paragraph) out.push(s.paragraph);
    if (s.list?.length) out.push(s.list.map((i) => `- ${i}`).join('\n'));
    for (const e of s.entries ?? []) {
      out.push(`### ${e.org ? `${e.title} - ${e.org}` : e.title}`);
      if (e.dateline) out.push(`*${e.dateline}*`);
      if (e.bullets.length) out.push(e.bullets.map((b) => `- ${b}`).join('\n'));
    }
  }
  return out.join('\n\n') + '\n';
}
