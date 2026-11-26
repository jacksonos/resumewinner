import { getDeps } from '@/composition';
import { tailorResume } from '@/application/tailor';
import { handle } from '../../../_lib/errors';

export async function POST(_req: Request, ctx: { params: Promise<{ id: string }> }) {
  return handle(async () => {
    const { id } = await ctx.params;
    return Response.json(await tailorResume(getDeps(), id));
  });
}
