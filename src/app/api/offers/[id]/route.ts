import { getDeps } from '@/composition';
import { handle } from '../../_lib/errors';

export async function GET(req: Request, ctx: { params: Promise<{ id: string }> }) {
  void req.url; // keeps the handler dynamic
  return handle(async () => {
    const { id } = await ctx.params;
    const saved = getDeps().store.offers.get(id);
    if (!saved) throw new Error('OFFER_NOT_FOUND');
    return Response.json(saved);
  });
}
