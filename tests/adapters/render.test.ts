import { describe, it, expect } from 'vitest';
import { toMarkdown } from '@/adapters/render/markdown';
import { toHtml } from '@/adapters/render/html';
import { toDocx } from '@/adapters/render/docx';
import { unzipSync, strFromU8 } from 'fflate';
import { toPdf } from '@/adapters/render/pdf';
import type { ResumeDoc } from '@/domain/resumeDoc';

export const doc: ResumeDoc = {
  name: 'Ana Rivera', headline: 'Full-stack developer',
  contactLine: 'me@x.cl | [LinkedIn](https://linkedin.com/in/ana) | Santiago',
  sections: [
    { heading: 'Summary', paragraph: 'Builds & ships <web> apps.' },
    { heading: 'Experience', entries: [
      { title: 'Developer', org: 'Acme', dateline: '2025-01 - Present', bullets: ['Built API', 'Cut costs 30%'] },
      { title: 'Intern', bullets: ['Wrote tests'] },
    ] },
    { heading: 'Skills', list: ['C#', 'SQL'] },
  ],
};

describe('toMarkdown', () => {
  it('renders the exact expected string', () => {
    expect(toMarkdown(doc)).toBe(`# Ana Rivera

Full-stack developer

me@x.cl | [LinkedIn](https://linkedin.com/in/ana) | Santiago

## Summary

Builds & ships <web> apps.

## Experience

### Developer - Acme

*2025-01 - Present*

- Built API
- Cut costs 30%

### Intern

- Wrote tests

## Skills

- C#
- SQL
`);
  });
});

describe('toHtml', () => {
  const h = toHtml(doc);
  it('has no table or img, escapes text, links contact markdown', () => {
    expect(h).not.toMatch(/<table|<img/i);
    expect(h).toContain('Builds &amp; ships &lt;web&gt; apps.');
    expect(h).toContain('<a href="https://linkedin.com/in/ana">LinkedIn</a>');
    expect(h).toContain('Cut costs 30%');
    expect(h).toContain('@page');
  });
});

describe('toDocx', () => {
  it('is a zip whose document.xml has name, bullets, hyperlink, tab and numbering', async () => {
    const buf = await toDocx(doc);
    expect(buf.subarray(0, 2).toString()).toBe('PK');
    const files = unzipSync(new Uint8Array(buf));
    const xml = strFromU8(files['word/document.xml']);
    for (const t of ['Ana Rivera', 'Built API', 'Cut costs 30%', 'Wrote tests', 'C#', 'SQL', '2025-01 - Present', 'LinkedIn'])
      expect(xml).toContain(t);
    expect(xml).toContain('<w:hyperlink');
    expect(xml).toContain('w:val="right"');
    expect(xml).toContain('<w:numPr>');
    expect(xml).toContain('1F4E79');
    expect(strFromU8(files['word/styles.xml'])).toContain('Calibri');
    expect(xml).not.toContain('[LinkedIn]');
  });
});

describe.skipIf(process.env.SKIP_PDF)('toPdf', () => {
  it('produces a one-page PDF', async () => {
    const pdf = await toPdf(toHtml(doc));
    expect(pdf.subarray(0, 5).toString()).toBe('%PDF-');
    expect((pdf.toString('latin1').match(/\/Type\s*\/Page[^s]/g) ?? []).length).toBe(1);
  }, 60_000);
});
