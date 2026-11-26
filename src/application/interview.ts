import type { Fact } from '../domain/types';
import type { Finding } from '../domain/consistency';
import type { Store } from './ports';
import { factId } from './importMaster';

export interface Question { id: string; factId: string; kind: 'confirm'|'metric'|'consistency'; prompt: string }
export type Answer = { questionId: string; action: 'confirm' } | { questionId: string; action: 'reject' } | { questionId: string; action: 'edit'; text: string }

export function buildQuestions(facts: Fact[], findings: Finding[]): Question[] {
  const qs: Question[] = [];
  const q = (kind: Question['kind'], f: string, prompt: string) => qs.push({ id: `${kind}:${f}`, factId: f, kind, prompt });
  for (const f of facts) if (f.status === 'unverified') q('confirm', f.id, `Is this true? "${f.text}"`);
  for (const f of facts) {
    if (f.status !== 'confirmed' || (f.type !== 'role' && f.type !== 'project')) continue;
    if (!facts.some((m) => m.type === 'metric' && m.parentId === f.id)) q('metric', f.id, `Any real number for "${f.text}"?`);
  }
  for (const fi of findings) if (fi.kind === 'overlap') q('consistency', fi.factIds[0], fi.message);
  return qs;
}

export function applyAnswer(store: Store, q: Question, a: Answer): void {
  if (a.action === 'edit' && q.kind === 'metric') {
    store.facts.upsertMany([{ id: factId('metric', a.text), type: 'metric', text: a.text, source: 'interview',
      status: 'confirmed', parentId: q.factId, tags: [] }]);
  } else if (q.kind === 'metric') {
    // confirm/reject of a metric question is a skip: never touch the role
  } else if (a.action === 'edit') {
    store.facts.update(q.factId, { text: a.text });
    store.facts.setStatus(q.factId, 'confirmed');
  } else store.facts.setStatus(q.factId, a.action === 'confirm' ? 'confirmed' : 'gap');
}
