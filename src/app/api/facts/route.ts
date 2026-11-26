import { getDeps } from '@/composition';
import { handle } from '../_lib/errors';

export async function GET(req: Request) {
  void req.url; // reading the request keeps this handler dynamic (never prerendered)
  return handle(async () => Response.json(getDeps().store.facts.all()));
}
