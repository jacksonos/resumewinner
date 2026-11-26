import { getDeps } from '@/composition';
import { handle } from '../_lib/errors';

export async function GET(req: Request) {
  void req.url; // keeps the handler dynamic
  return handle(async () => {
    const { store } = getDeps();
    return Response.json(store.versions.list().map((v) => {
      const o = store.offers.get(v.offerId)?.offer;
      return { id: v.id, offerId: v.offerId, createdAt: v.createdAt, title: o?.title ?? '', company: o?.company ?? '', dropped: v.dropped.length };
    }));
  });
}
