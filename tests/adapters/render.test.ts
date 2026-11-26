import { describe, it, expect } from 'vitest';
import { toMarkdown } from '@/adapters/render/markdown';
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
