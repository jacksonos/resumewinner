import { describe, it, expect } from 'vitest';
import { toMarkdown } from '@/adapters/render/markdown';
import { toHtml } from '@/adapters/render/html';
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
