import { getDeps } from '@/composition';
import { buildQuestions } from '@/application/interview';
import { findOverlaps } from '@/domain/consistency';

export const currentQuestions = () => {
  const facts = getDeps().store.facts.all();
  return buildQuestions(facts, findOverlaps(facts, new Date().toISOString().slice(0, 7)));
};
