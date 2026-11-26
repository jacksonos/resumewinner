import { describe, it, expect } from 'vitest';
import { parseMasterMarkers, overlapsFlagged } from '@/domain/masterMarkers';

const md = [
  '# Ana',
  '## Habilidades',
  '- **Next.js** (curso) [VERIFICAR]',
  '- Java 17',
  '## Experiencia',
  '### Dev, Acme',
  '* TDD en algunos módulos, por confirmar',
  '## Brechas conocidas',
  '- **.NET**: sin experiencia',
  '1. `MongoDB`',
  '| Kafka | no |',
  '## Otra',
  '- algo',
].join('\n');

describe('parseMasterMarkers', () => {
  const m = parseMasterMarkers(md);
  it('collects gap items under a brechas/gaps heading, markup stripped', () => {
    expect(m.gapItems).toEqual([
      { section: 'Brechas conocidas', text: '.NET: sin experiencia' },
      { section: 'Brechas conocidas', text: 'MongoDB' },
      { section: 'Brechas conocidas', text: 'Kafka | no' },
    ]);
  });
  it('collects flagged lines cleaned of marker, with their heading (accents, any case)', () => {
    expect(m.flagged).toEqual([
      { section: 'Habilidades', text: 'Next.js (curso)' },
      { section: 'Dev, Acme', text: 'TDD en algunos módulos,' },
    ]);
    expect(parseMasterMarkers('## X\n- Foo POR CONFIRMAR').flagged[0].text).toBe('Foo');
  });
});

describe('overlapsFlagged', () => {
  it('matches reworded variants', () => {
    expect(overlapsFlagged('Experiencia con AWS S3', 'AWS S3 (por confirmar)')).toBe(true);
    expect(overlapsFlagged('Next.js [VERIFICAR]', 'Next.js (curso)')).toBe(true);
    expect(overlapsFlagged('TDD en módulos', 'TDD en algunos módulos,')).toBe(true);
  });
  it('rejects unrelated', () => {
    expect(overlapsFlagged('Java 17', 'AWS S3')).toBe(false);
    expect(overlapsFlagged('Experiencia con Spring Boot', '.NET: no tengo experiencia con .NET ni C#.')).toBe(false);
    expect(overlapsFlagged('', 'AWS')).toBe(false);
  });
});
