import { describe, it, expect } from 'vitest';
import { isEducationLike, parentEntryOf, parseMasterStructure } from '@/domain/masterStructure';

describe('isEducationLike', () => {
  it('flags degree wording without a job title', () => {
    for (const t of ['Civil Engineering, Universidad de Fibra Co', 'B.S. Computer Science', 'BSc Physics, Orbit Labs College', 'Graduated Aug 2015',
      'Egresado de Licenciatura en Biología', 'Máster en Datos', "Master's in Data"]) expect(isEducationLike(t), t).toBe(true);
  });
  it('never flags real jobs or unrelated text', () => {
    for (const t of ['Civil Engineer, Fibra Co', 'Scrum Master, Orbit Labs', 'Software Developer - University of Orbit Labs', 'Ingeniero de software, Acme', 'Dev, Acme'])
      expect(isEducationLike(t), t).toBe(false);
  });
});

const md = ['# Ana', '## Experiencia', '### Dev, Acme (2023-07 – 2025-10)', '- Built API.', '#### Junior, Nexa', '- Fixed bugs.',
  '## Proyectos', '- **Agenda**: API de citas.', '- detalle suelto', '**Blog** sitio personal', '### Tienda', '- Carrito.',
  '## Educación', '### Uni', '- BSc'].join('\n');

describe('parseMasterStructure', () => {
  const { entries } = parseMasterStructure(md);
  it('finds roles under experience and projects as headings or bold items, nothing else', () => {
    expect(entries.map((e) => [e.kind, e.title, e.line])).toEqual([
      ['role', 'Dev, Acme (2023-07 – 2025-10)', 2], ['role', 'Junior, Nexa', 4],
      ['project', 'Agenda', 7], ['project', 'Blog', 9], ['project', 'Tienda', 10],
    ]);
  });
  it('finds the nearest preceding entry of the same section', () => {
    expect(parentEntryOf(md, entries, 'Fixed bugs.')?.title).toBe('Junior, Nexa');
    expect(parentEntryOf(md, entries, 'Carrito.')?.title).toBe('Tienda');
    expect(parentEntryOf(md, entries, 'BSc')).toBeUndefined();
    expect(parentEntryOf(md, entries, 'Not there')).toBeUndefined();
  });
});
