import { describe, it, expect } from 'vitest';
import { parentEntryOf, parseMasterStructure } from '@/domain/masterStructure';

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
