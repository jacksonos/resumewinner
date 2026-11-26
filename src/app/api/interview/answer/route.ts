import { getDeps } from '@/composition';
import { applyAnswer, type Answer } from '@/application/interview';
import { currentQuestions } from '../../_lib/questions';
import { handle, readJson } from '../../_lib/errors';

export async function POST(req: Request) {
  return handle(async () => {
    const body = await readJson(req);
    const { questionId, action, text } = body;
    if (typeof questionId !== 'string') throw new Error('BAD_REQUEST');
    if (action !== 'confirm' && action !== 'reject' && !(action === 'edit' && typeof text === 'string' && text.trim()))
      throw new Error('BAD_REQUEST');
    const q = currentQuestions().find((x) => x.id === questionId);
    if (!q) throw new Error('QUESTION_NOT_FOUND');
    applyAnswer(getDeps().store, q, body as unknown as Answer);
    return Response.json(currentQuestions());
  });
}
