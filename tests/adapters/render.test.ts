import { describe, it, expect } from 'vitest';
import { toMarkdown } from '@/adapters/render/markdown';
import { toHtml } from '@/adapters/render/html';
import { toDocx } from '@/adapters/render/docx';
import { unzipSync, strFromU8 } from 'fflate';
import { toPdf } from '@/adapters/render/pdf';
import { exportVersion } from '@/application/exportVersion';
import { mkdtempSync, readdirSync, readFileSync, existsSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import type { Store } from '@/application/ports';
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

describe('a profile without name, headline or contact', () => {
  const bare: ResumeDoc = { ...doc, name: '', headline: '', contactLine: '' };
  it('markdown has no empty H1 and starts at the first section', () => {
    const m = toMarkdown(bare);
    expect(m.startsWith('## Summary')).toBe(true);
    expect(m).not.toMatch(/^# /m);
  });
  it('html has no empty h1, headline or contact block', () => {
    const h = toHtml(bare);
    expect(h).not.toMatch(/<h1|class="headline"|class="contact"/);
    expect(toHtml(doc)).toContain('<h1>Ana Rivera</h1>');
  });
  it('docx has no empty leading paragraphs and still opens', async () => {
    const xml = strFromU8(unzipSync(new Uint8Array(await toDocx(bare)))['word/document.xml']);
    expect(xml).not.toContain('Ana Rivera');
    expect(xml).toMatch(/<w:body><w:p>(?:(?!<\/w:p>)[\s\S])*SUMMARY/);
  });
});

describe.skipIf(process.env.SKIP_PDF)('toPdf', () => {
  it('produces a one-page PDF', async () => {
    const pdf = await toPdf(toHtml(doc));
    expect(pdf.subarray(0, 5).toString()).toBe('%PDF-');
    expect((pdf.toString('latin1').match(/\/Type\s*\/Page[^s]/g) ?? []).length).toBe(1);
  }, 60_000);
});

describe('exportVersion', () => {
  const version = { id: 'v1', offerId: 'o1', createdAt: '2026-11-25T14:05:09Z', doc, factIds: [], dropped: [] };
  const offer = { id: 'o1', title: 'Desarrollador Full-Stack Sr.', company: 'Acme S.A.', language: 'es', raw: '', requirements: [] };
  const store = {
    versions: { get: (id: string) => (id === 'v1' ? version : undefined) },
    offers: { get: (id: string) => (id === 'o1' ? { offer, fit: { items: [], score: 0, ceiling: 0 } } : undefined) },
  } as unknown as Store;
  const pdf = process.env.SKIP_PDF ? undefined : async (d: ResumeDoc) => toPdf(toHtml(d));

  it('writes CV.md, CV.docx and CV.pdf into a dated, slugged folder', async () => {
    const dir = mkdtempSync(join(tmpdir(), 'cv-export-'));
    const r = await exportVersion({ store, toMarkdown, toDocx, toPdf: pdf }, 'v1', dir);
    expect(readdirSync(dir)).toEqual(['2026-11-25_1405_desarrollador-full-stack-sr_acme-s-a']);
    expect(r.folder).toBe(join(dir, readdirSync(dir)[0]));
    const want = process.env.SKIP_PDF ? ['CV.docx', 'CV.md'] : ['CV.docx', 'CV.md', 'CV.pdf'];
    expect([...r.files].sort()).toEqual(want);
    expect(readdirSync(r.folder).sort()).toEqual(want);
    expect(readFileSync(join(r.folder, 'CV.md'), 'utf8')).toBe(toMarkdown(doc));
    expect(existsSync(join(r.folder, 'CV.docx'))).toBe(true);
  }, 60_000);
  it('rejects an unknown version', async () => {
    await expect(exportVersion({ store, toMarkdown, toDocx }, 'nope', tmpdir())).rejects.toThrow('VERSION_NOT_FOUND');
  });
});
