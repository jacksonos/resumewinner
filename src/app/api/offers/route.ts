import { getDeps } from '@/composition';
import { analyzeOffer } from '@/application/analyzeOffer';
import { handle, readJson } from '../_lib/errors';

export async function POST(req: Request) {
  return handle(async () => {
    const { raw } = await readJson(req);
    if (typeof raw !== 'string' || !raw.trim()) throw new Error('EMPTY_OFFER');
    return Response.json(await analyzeOffer(getDeps(), raw));
  });
}
