import { getDeps } from '@/composition';
import { importMaster } from '@/application/importMaster';
import { summarizeFacts } from '@/domain/factSummary';
import { handle, readJson } from '../_lib/errors';

export async function POST(req: Request) {
  return handle(async () => {
    const { markdown } = await readJson(req);
    if (typeof markdown !== 'string' || !markdown.trim()) throw new Error('BAD_REQUEST');
    const deps = getDeps();
    const result = await importMaster(deps, markdown);
    return Response.json({ ...result, summary: summarizeFacts(deps.store.facts.all()) });
  });
}
