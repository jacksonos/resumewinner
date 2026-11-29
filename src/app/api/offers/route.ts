import { getDeps } from '@/composition';
import { analyzeOffer } from '@/application/analyzeOffer';
import { handle, readJson } from '../_lib/errors';

/** Offers, newest first. The schema has no created-at column, so "newest" is reverse insertion order. */
export async function GET(req: Request) {
  void req.url; // keeps the handler dynamic
  return handle(async () => {
    const { store } = getDeps();
    return Response.json(store.offers.list().reverse().map((o) => {
      const fit = store.offers.get(o.id)?.fit;
      return { id: o.id, title: o.title, company: o.company, language: o.language, requirements: o.requirements.length, score: fit?.score ?? null, ceiling: fit?.ceiling ?? null };
    }));
  });
}

export async function POST(req: Request) {
  return handle(async () => {
    const { raw } = await readJson(req);
    if (typeof raw !== 'string' || !raw.trim()) throw new Error('EMPTY_OFFER');
    return Response.json(await analyzeOffer(getDeps(), raw));
  });
}
